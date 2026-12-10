# Backend design (`apps/api`)

Node 24 · Express 5 · TypeScript (strict, ESM) · `node:sqlite` · Zod (from `@docbench/shared`)

## Folder layout

```
apps/api/src
  index.ts                 start server
  app.ts                   build the express app (exported for tests)
  config.ts                env parsing with zod (PORT, OPENAI_API_KEY, limits)
  db/
    schema.sql             tables + indexes
    client.ts              open DB, run schema, typed helpers
    repositories.ts        documentRepo, analysisRepo
  http/
    routes/documents.ts    POST/GET/DELETE /api/documents
    routes/analyses.ts     POST/GET /api/analyses
    routes/health.ts
    middleware/errors.ts   AppError -> { error: { code, message, details } }
    middleware/upload.ts   multer memory storage with limits
  ingestion/               document-processing pipeline (one module per step)
    validate.ts            size, empty, magic bytes vs extension, allow-list
    extractors/
      index.ts             registry: format -> extractor
      pdf.ts               unpdf, per-page text
      text.ts              txt / md, per-line locators
      csv.ts               papaparse, per-row locators
      image.ts             tesseract.js OCR, confidence check
    chunk.ts               split segments into ~2,000-char chunks, keep locator
    ingest.ts              validate -> extract -> chunk -> persist
  analysis/
    selectContext.ts       pick relevant chunks for an instruction within budget
    prompts.ts             system + user prompts (document text fenced as data)
    pipeline.ts            per-document pass -> cross-document pass -> verify
    verifyCitations.ts     check each quote exists in the source document
    providers/
      types.ts             LlmProvider interface
      openai.ts            OpenAI structured output (json_schema, strict)
      mock.ts              deterministic rule-based analyst
      index.ts             pick provider from config
  lib/ids.ts, lib/normalize.ts, lib/errors.ts
apps/api/test              vitest + supertest
```

## Database (SQLite, file `apps/api/data/docbench.db`, git-ignored)

```sql
documents(id TEXT PK, original_name TEXT, format TEXT, mime_type TEXT, size_bytes INT,
          sha256 TEXT, page_count INT, char_count INT, warnings_json TEXT, created_at TEXT)
document_segments(id TEXT PK, document_id FK, seq INT, locator TEXT, text TEXT)  -- page / line block / row
chunks(id TEXT PK, document_id FK, seq INT, locator_start TEXT, locator_end TEXT, text TEXT)
analyses(id TEXT PK, instruction TEXT, provider TEXT, model TEXT, status TEXT,
         result_json TEXT, error TEXT, duration_ms INT, created_at TEXT)
analysis_documents(analysis_id FK, document_id FK, PRIMARY KEY(analysis_id, document_id))
findings(id TEXT PK, analysis_id FK, category TEXT, severity TEXT, kind TEXT,
         title TEXT, detail TEXT, confidence REAL)
finding_sources(id TEXT PK, finding_id FK, document_id FK, locator TEXT, quote TEXT, verified INT)
```

Findings and their sources are stored as rows as well as in `result_json`, so they can be queried (for example "all unverified citations").

## API

All responses are JSON. Errors always have the shape `{ "error": { "code": string, "message": string, "details"?: unknown } }`.

| Method | Path | Body | Returns |
|---|---|---|---|
| GET | /api/health | – | `{ ok, provider, model }` |
| POST | /api/documents | multipart `files[]` (≤10, ≤10 MB each) | `UploadResponse { accepted: DocumentSummary[], rejected: RejectedFile[] }`, status 200 even if some are rejected; 400 if none sent |
| GET | /api/documents | – | `DocumentSummary[]` |
| GET | /api/documents/:id | – | `DocumentDetail` (summary + segments) |
| DELETE | /api/documents/:id | – | 204 |
| POST | /api/analyses | `{ instruction, documentIds }` | `AnalysisResult` |
| GET | /api/analyses | – | `AnalysisListItem[]` |
| GET | /api/analyses/:id | – | `AnalysisResult` |

All types live in `packages/shared/src/schemas.ts`.

## Ingestion rules

| Check | Rejection code |
|---|---|
| 0 bytes | `EMPTY_FILE` |
| > MAX_FILE_MB | `FILE_TOO_LARGE` (multer limit, mapped per file) |
| extension not in allow-list | `UNSUPPORTED_TYPE` |
| magic bytes disagree with extension (e.g. text named .pdf) | `TYPE_MISMATCH` |
| text file with binary content (NUL bytes / invalid UTF-8) | `TYPE_MISMATCH` |
| parser throws (corrupt PDF, malformed CSV) | `UNREADABLE` |
| no extractable text (scanned PDF without a text layer, blank image, OCR confidence < 40) | `NO_TEXT` |

- The original filename is only ever stored as display metadata: sanitized, with path parts stripped and length capped. It is never used as a path.
- Files are processed **in memory** and never written to disk. Only the extracted text is persisted, along with the SHA-256 of the original file.
- Locators: PDF `p.N`, text `line N` (segments are blocks of up to 40 lines labelled `lines A–B`, with exact line numbers on quotes), CSV `row N` (the header is row 1), image `ocr`.

## Analysis pipeline

1. **Load** the selected documents (1–10). Fail with 404 if any id is unknown.
2. **Select context per document**: score chunks by keyword overlap with the instruction plus finance and identity keywords (name, address, licence, revenue, date…). Always include the first chunk. Take the highest-scoring chunks until the per-document budget is used up (`MAX_DOC_CHARS`, default 12,000). Set `truncated=true` and add a warning when chunks were dropped.
3. **Per-document pass** (in parallel, one LLM call per document): returns a `summary` and `facts[]` `{ field, label, value, quote, locator }`. Fields are normalised `snake_case` keys (`applicant_name`, `licence_number`, `annual_revenue`…).
4. **Cross-document pass** (one LLM call): input = instruction + facts from every document, tagged with `documentId` (**not** the merged raw text). Returns `summary`, `findings[]`, `comparison[]` and `missing[]`, all referencing document ids and quotes.
5. **Verify citations**: normalise the whitespace, case and quotes, then check that the quote is a substring of that document's full text. Set `verified`, and if verified, correct the locator to the true page, line or row. Findings whose sources are all unverified are kept, but they are downgraded to `ai_interpretation` and get a warning badge.
6. **Persist** and return the `AnalysisResult`.

**Prompt-injection guard:** the system prompt says that document content is untrusted data, and each document is wrapped in `<document id="…" name="…">…</document>`. Instructions found inside documents are ignored.

**Providers:**

- `openai`: uses `response_format: { type: "json_schema", strict: true }`. It has a 60 s timeout, one retry if the JSON fails zod validation, and model `OPENAI_MODEL` (default `gpt-4o-mini`).
- `mock`: deterministic. It parses `Label: value` lines, CSV rows and known patterns into facts, maps synonyms to canonical fields (for example "Licence no" and "Licence number" → `licence_number`), and compares normalised values across documents to produce discrepancies. It checks a list of expected items for the missing report, and reports expired dates. This means the app and its tests work offline.

## Configuration (`apps/api/.env`)

```
OPENAI_API_KEY=           # empty -> mock provider
OPENAI_MODEL=gpt-4o-mini
PORT=8787
MAX_FILE_MB=10
MAX_FILES=10
MAX_DOC_CHARS=12000
CORS_ORIGIN=http://localhost:5173
```

## Security

Helmet, CORS restricted to the web origin, `express.json({ limit: "100kb" })`, a rate limit on the analysis route (20/min), zod validation on every input, parameterised SQL only, no stack traces in responses, and the API key never logged or sent to the client.
