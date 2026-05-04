# PDF Converter

Convert PDF files to Markdown, JSON, HTML, or text using [@opendataloader/pdf](https://opendataloader.org/docs/quick-start-nodejs).

## Prerequisites

- **Node.js 20+**
- **Java 11+** (verify with `java -version`)

## Setup

```bash
npm install
```

## Usage

### 1. Add your PDF files

Place PDF files in the `input/` folder (or update `INPUT_FILES` in `src/index.js`).

### 2. Run the converter

```bash
npm start
```

Output will be written to the `output/` folder.

### 3. CLI usage (alternative)

```bash
npm run convert -- input/sample.pdf -o output/ -f markdown
```

## Configuration

Edit `src/index.js` to customize:

- `INPUT_FILES` — files or folders to convert
- `OUTPUT_DIR` — where to save output
- `FORMAT` — output format (`markdown`, `json`, `html`, `text`, etc.)

## Available Formats

- `json` — structured JSON output
- `markdown` — clean Markdown
- `markdown-with-images` — Markdown with embedded images
- `html` — HTML output
- `text` — plain text
- `pdf` — processed PDF

## Learn More

- [OpenDataLoader Docs](https://opendataloader.org/docs/quick-start-nodejs)
- [JSON Schema Reference](https://opendataloader.org/docs/json-schema)
