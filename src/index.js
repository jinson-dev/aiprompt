import { convert } from "@opendataloader/pdf";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from "fs";
import { resolve, join, basename, extname } from "path";
import "dotenv/config";
import PROMPT from "./prompt.js";

// --- Config ---
const INPUT_DIR = "input";
const OUTPUT_DIR = "output";
const MARKDOWN_DIR = join(OUTPUT_DIR, "markdown");

// Ensure output directories exist
[OUTPUT_DIR, MARKDOWN_DIR].forEach((dir) => {
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
});

// --- Gemini setup ---
const apiKey = process.env.GEMINI_API_KEY;
if (!apiKey) {
  console.error("❌ GEMINI_API_KEY is not set in .env");
  process.exit(1);
}
const genAI = new GoogleGenerativeAI(apiKey);
const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash-lite" });

async function extractWithGemini(markdownContent) {
  const prompt = `${PROMPT}

------------------------------------------------------------
PDF CONTENT (Markdown extracted from invoice):
------------------------------------------------------------
${markdownContent}
`;

  const result = await model.generateContent(prompt);
  const text = result.response.text().trim();

  // Strip markdown code fences if Gemini wraps the response
  const cleaned = text.replace(/^```json\s*/i, "").replace(/^```\s*/i, "").replace(/```\s*$/i, "").trim();

  return JSON.parse(cleaned);
}

async function processFile(pdfPath) {
  const name = basename(pdfPath, extname(pdfPath));
  console.log(`\n📄 Processing: ${pdfPath}`);

  // Step 1: Convert PDF to Markdown
  console.log("  → Converting PDF to Markdown...");
  await convert([resolve(pdfPath)], {
    outputDir: MARKDOWN_DIR,
    format: "markdown",
    quiet: true,
  });

  const mdPath = join(MARKDOWN_DIR, `${name}.md`);
  if (!existsSync(mdPath)) {
    console.error(`  ❌ Markdown file not found: ${mdPath}`);
    return;
  }

  const markdownContent = readFileSync(mdPath, "utf-8");

  // Step 2: Send to Gemini for structured extraction
  console.log("  → Sending to Gemini for data extraction...");
  const mapped = await extractWithGemini(markdownContent);

  // Step 3: Save result
  const outputPath = join(OUTPUT_DIR, `${name}_mapped.json`);
  writeFileSync(outputPath, JSON.stringify(mapped, null, 2), "utf-8");
  console.log(`  ✅ Saved: ${outputPath}`);
}

async function main() {
  // Find all PDFs in input folder
  const files = readdirSync(INPUT_DIR)
    .filter((f) => extname(f).toLowerCase() === ".pdf")
    .map((f) => join(INPUT_DIR, f));

  if (files.length === 0) {
    console.log("No PDF files found in input/ folder.");
    process.exit(0);
  }

  console.log(`Found ${files.length} PDF file(s).`);

  for (const file of files) {
    await processFile(file);
  }

  console.log("\n🎉 All done!");
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
