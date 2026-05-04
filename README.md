# PDF Invoice Converter API

Converts PDF invoices to structured JSON using OpenDataLoader + Gemini AI.
Deploy to Railway — Java 17 + Node 20 included via Dockerfile.

## Endpoints

### `POST /api/convert`
Upload a PDF and receive mapped invoice JSON.

**Request:** `multipart/form-data`, field name: `pdf`

**Response:**
```json
{
  "success": true,
  "filename": "invoice",
  "data": [ { ...invoice schema... } ]
}
```

### `GET /health`
Returns `{ "status": "ok" }`

---

## Local Development

```bash
cp .env.example .env   # add your GEMINI_API_KEY
npm install
npm run dev
```

Test with curl:
```bash
curl -X POST http://localhost:3000/api/convert \
  -F "pdf=@input/file1.pdf"
```

---

## Deploy to Railway

1. Push this repo to GitHub
2. [railway.app](https://railway.app) → New Project → Deploy from GitHub
3. Railway auto-detects the `Dockerfile` (Java 17 + Node 20)
4. Add environment variables:
   - `GEMINI_API_KEY` = your Gemini API key
5. Done — Railway gives you a public URL like `https://your-app.railway.app`
