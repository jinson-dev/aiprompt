import express from "express";
import cors from "cors";
import multer from "multer";
import { convert } from "@opendataloader/pdf";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { readFileSync, existsSync, mkdirSync, unlinkSync, renameSync } from "fs";
import { resolve, join, basename } from "path";
import "dotenv/config";
import PROMPT from "./prompt.js";

const app  = express();
const PORT = process.env.PORT || 3000;

app.use(cors({ origin: process.env.FRONTEND_URL || "*", methods: ["POST", "GET"] }));
app.use(express.json());

// --- Temp dirs ---
const UPLOAD_DIR = "/tmp/pdf-uploads";
const MD_DIR     = "/tmp/pdf-markdown";
[UPLOAD_DIR, MD_DIR].forEach((d) => { if (!existsSync(d)) mkdirSync(d, { recursive: true }); });

// --- Multer ---
const upload = multer({
  dest: UPLOAD_DIR,
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (_, file, cb) => {
    file.mimetype === "application/pdf"
      ? cb(null, true)
      : cb(new Error("Only PDF files are allowed"));
  },
});

// --- Gemini ---
const apiKey = process.env.GEMINI_API_KEY;
if (!apiKey) { console.error("❌ GEMINI_API_KEY missing"); process.exit(1); }
const genAI = new GoogleGenerativeAI(apiKey);
const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash-lite" });

// --- SSE helper ---
function sseStage(res, step, total, message, meta = {}) {
  res.write(`event: stage\ndata: ${JSON.stringify({ step, total, message, ...meta })}\n\n`);
}

function sseDone(res, payload) {
  res.write(`event: done\ndata: ${JSON.stringify(payload)}\n\n`);
  res.end();
}

function sseError(res, message) {
  res.write(`event: error\ndata: ${JSON.stringify({ error: message })}\n\n`);
  res.end();
}

// --- Health ---
app.get("/health", (_, res) => res.json({ status: "ok" }));

// --- POST /api/convert  (SSE streaming response) ---
app.post("/api/convert", upload.single("pdf"), async (req, res) => {
  // Set SSE headers immediately
  res.setHeader("Content-Type",  "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection",    "keep-alive");
  res.flushHeaders();

  const TOTAL_STEPS = 4;

  if (!req.file) {
    return sseError(res, "No PDF file uploaded");
  }

  const uploadedPath = req.file.path;
  const originalName = basename(req.file.originalname, ".pdf");
  const pdfPath      = `${uploadedPath}.pdf`;

  try {
    // ── Stage 1: File received ──────────────────────────────────────────
    sseStage(res, 1, TOTAL_STEPS, "PDF received", {
      filename: req.file.originalname,
      size:     req.file.size,
    });

    renameSync(uploadedPath, pdfPath);

    // ── Stage 2: PDF → Markdown ─────────────────────────────────────────
    sseStage(res, 2, TOTAL_STEPS, "Converting PDF to Markdown...");

    await convert([resolve(pdfPath)], {
      outputDir: MD_DIR,
      format:    "markdown",
      quiet:     true,
    });

    const mdPath = join(MD_DIR, `${basename(pdfPath, ".pdf")}.md`);

    if (!existsSync(mdPath)) {
      return sseError(res, "Markdown conversion failed — output file not found");
    }

    const markdownContent = readFileSync(mdPath, "utf-8");
    const lineCount       = markdownContent.split("\n").length;

    sseStage(res, 2, TOTAL_STEPS, "Markdown conversion complete", {
      lines: lineCount,
    });

    // ── Stage 3: Gemini extraction ──────────────────────────────────────
    sseStage(res, 3, TOTAL_STEPS, "Sending to Gemini for data extraction...");

    const prompt = `${PROMPT}

------------------------------------------------------------
PDF CONTENT (Markdown extracted from invoice):
------------------------------------------------------------
${markdownContent}
`;

    const geminiResult = await model.generateContent(prompt);
    const raw          = geminiResult.response.text().trim();
    const cleaned      = raw
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i,     "")
      .replace(/```\s*$/i,     "")
      .trim();

    const mapped = JSON.parse(cleaned);

    const itemCount = mapped?.[0]?.Itemlist?.length ?? 0;

    sseStage(res, 3, TOTAL_STEPS, "Gemini extraction complete", {
      items: itemCount,
    });

    // ── Stage 4: Cleanup & done ─────────────────────────────────────────
    sseStage(res, 4, TOTAL_STEPS, "Finalising...");

    [pdfPath, mdPath].forEach((f) => { try { unlinkSync(f); } catch (_) {} });

    sseDone(res, {
      success:  true,
      filename: originalName,
      data:     mapped,
    });

  } catch (err) {
    console.error("Conversion error:", err);
    [uploadedPath, pdfPath].forEach((f) => { try { unlinkSync(f); } catch (_) {} });
    sseError(res, err.message || "Conversion failed");
  }
});

app.listen(PORT, () => console.log(`✅ Server running on port ${PORT}`));
