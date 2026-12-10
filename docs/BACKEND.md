# Backend design (`apps/api`)

Node ≥ 22.5 (24 pinned) · Express 5 · TypeScript (strict, ESM) · `node:sqlite` · Zod (from `@docbench/shared`)

## Folder layout

```
apps/api/src
  index.ts                 load config, open DB, start server on HOST:PORT, graceful shutdown
  app.ts                   build the express app with injected deps (exported for tests)
  config.ts                env parsing with zod (every variable below, with defaults)
  db/
    schema.sql             tables + indexes
    client.ts              open DB (WAL, foreign keys), run schema
    repositories.ts        documentRepo, analysisRepo (stored JSON validated on read)
  http/
    routes/documents.ts    POST/GET/DELETE /api/documents (upload rate limit)
    routes/analyses.ts     POST/GET /api/analyses (analysis rate limit)
    routes/health.ts       provider, model, limits
    middleware/errors.ts   AppError / ZodError / MulterError -> { error: { code, message, details } }
    middleware/upload.ts   multer with bounded memory storage (per-file size and count rejections)
    webApp.ts              serve apps/web/dist with a CSP (production)
  ingestion/
    validate.ts            size, empty, allow-list, magic bytes, UTF-8; file-name sanitising
    extractors/
      index.ts             registry: format -> extractor
      pdf.ts               unpdf, per-page text
      text.ts              txt / md, per-line locators
      csv.ts               papaparse, per-row locators
      image.ts             tesseract.js OCR (one shared worker, per-image timeout), confidence check
    chunk.ts               segments (page / 40-line block / row / ocr) and ~2,000-char chunks with locators
    ingest.ts              validate -> extract -> segment/chunk -> persist (never throws for bad files)
  analysis/
    keywords.ts            instruction keywords + domain keywords
    selectContext.ts       pick relevant chunks for an instruction within budget
    prompts.ts             system + user prompts (document text fenced as data)
    pipeline.ts            the analysis pipeline (below)
    periods.ts             structured fiscal period on every fact
    ruleChecks.ts          merge deterministic rule findings with the LLM output
    verifyCitations.ts     CitationVerifier: check each quote in its source document, correct the locator
    providers/
      types.ts             LlmProvider interface + raw output schemas
      jsonSchemas.ts       strict JSON schemas for OpenAI structured output
      openai.ts            OpenAI chat completions, json_schema strict, one retry
      mock.ts              offline analyst = rule engine below
      mock/extractFacts.ts, mock/crossCheck.ts, mock/fields.ts   facts, cross-checks, canonical fields
      index.ts             openai when OPENAI_API_KEY is set, else mock
  lib/                     normalize (amounts, dates, names), concurrency (mapSettled), errors, logger, ids
apps/api/test              vitest + supertest (12 files)
```

## Database (SQLite, `apps/api/data/docbench.db`, git-ignored)

```sql
documents(id TEXT PK, original_name TEXT, format TEXT, mime_type TEXT, size_bytes INT, sha256 TEXT,
          page_count INT, char_count INT, chunk_count INT, warnings_json TEXT, created_at TEXT)
document_segments(id TEXT PK, document_id FK CASCADE, seq INT, locator TEXT, text TEXT)  -- page / line block / row / ocr
chunks(id TEXT PK, document_id FK CASCADE, seq INT, locator_start TEXT, locator_end TEXT, text TEXT)
analyses(id TEXT PK, instruction TEXT, provider TEXT, model TEXT, status TEXT CHECK (completed|failed),
         result_json TEXT, error TEXT, duration_ms INT, created_at TEXT)
analysis_documents(analysis_id FK CASCADE, document_id FK CASCADE, PRIMARY KEY(analysis_id, document_id))
findings(id TEXT PK, analysis_id FK CASCADE, category TEXT, severity TEXT, kind TEXT,
         title TEXT, detail TEXT, confidence REAL)
finding_sources(id TEXT PK, finding_id FK CASCADE, document_id FK NULL ON DELETE SET NULL,
                locator TEXT, quote TEXT, verified INT)
```

Findings and their sources are stored as rows as well as in `result_json`, so they can be queried (for example "all unverified citations"), and a past result reopens exactly as shown even after a document is deleted. Failed runs are stored with `status = 'failed'` and the error code; history lists the latest 100 completed runs.

## API

All responses are JSON. Errors always have the shape `{ "error": { "code": string, "message": string, "details"?: unknown } }`.

| Method | Path | Body | Success | Returns |
|---|---|---|---|---|
| GET | /api/health | – | 200 | `{ ok, provider, model, limits: { maxFileMb, maxFiles, acceptedExtensions } }` |
| POST | /api/documents | multipart field `files` (or `files[]`) | 200 | `UploadResponse { accepted, rejected }`, 200 even if some are rejected; 400 `NO_FILES` if none sent |
| GET | /api/documents | – | 200 | `DocumentSummary[]`, newest first |
| GET | /api/documents/:id | – | 200 | `DocumentDetail` (summary + segments) |
| DELETE | /api/documents/:id | – | 204 | – |
| POST | /api/analyses | `{ instruction, documentIds }` | 201 | `AnalysisResult` |
| GET | /api/analyses | – | 200 | `AnalysisListItem[]` |
| GET | /api/analyses/:id | – | 200 | `AnalysisResult` |

Error statuses: `VALIDATION_ERROR` 400, `NO_FILES` 400, `TOO_MANY_FILES` 400, `NOT_FOUND` 404, `PAYLOAD_TOO_LARGE` 413, `RATE_LIMITED` 429, `AI_PROVIDER_ERROR` 502, `AI_INVALID_OUTPUT` 502, `INTERNAL_ERROR` 500. All types live in `packages/shared/src/schemas.ts`.

After `npm run build`, the same server also serves `apps/web/dist` (`WEB_DIST_DIR`): hashed assets with long-lived caching, and `index.html` for any other HTML GET outside `/api`. API routes and API 404s stay JSON.

## Ingestion rules

| Check | Rejection code |
|---|---|
| 0 bytes | `EMPTY_FILE` |
| > MAX_FILE_MB | `FILE_TOO_LARGE` (per file; the storage engine drains the stream instead of buffering it) |
| more than MAX_FILES in one request | `TOO_MANY_FILES` (per file, for the extras) |
| extension not in allow-list | `UNSUPPORTED_TYPE` |
| magic bytes disagree with extension (e.g. text named .pdf) | `TYPE_MISMATCH` |
| text file with binary content (NUL bytes / invalid UTF-8) | `TYPE_MISMATCH` |
| parser throws (corrupt or password-protected PDF, malformed CSV), OCR timeout or OCR unavailable | `UNREADABLE` |
| no extractable text (PDF without a text layer, blank image, OCR confidence < 40) | `NO_TEXT` |

- Hard caps protect the process: a file over 5x the limit, or more than 3x `MAX_FILES` files, fails the whole request (413 / 400).
- Files in one request are ingested one at a time, which bounds memory and OCR load. OCR uses one shared Tesseract worker, one image at a time, with `OCR_TIMEOUT_MS` per image. The language data is downloaded once into `TESSDATA_DIR`.
- The original filename is only ever stored as display metadata: percent-decoded once, path parts and control/reserved characters stripped, length capped at 120. It is never used as a path.
- Files are processed **in memory** and never written to disk. Only the extracted text is persisted, along with the SHA-256 of the original file.
- Locators: PDF `p.N`, text `line N` (segments are blocks of up to 40 lines labelled `lines A–B`, with exact line numbers on quotes), CSV `row N` (the header is row 1), image `ocr`.

## Analysis pipeline (`analysis/pipeline.ts`)

1. **Load** the selected documents (1–10). Fail with 404 if any id is unknown.
2. **Select context per document**: documents within the budget are sent whole. Otherwise chunks are scored by keyword overlap with the instruction (3x) plus finance and identity keywords; the first chunk is always included (cut to the budget if needed), then the highest-scoring chunks until `MAX_DOC_CHARS` is used. Truncation sets `truncated=true` and adds a warning.
3. **Per-document pass**: one LLM call per document, at most `AI_CONCURRENCY` in flight (`mapSettled`). Returns a `summary` and `facts[]` `{ field, label, value, quote, locator, period }` with canonical `snake_case` fields. One failed document becomes a warning and an empty fact list; if all fail, the analysis fails.
4. **Periods** (`periods.ts`): every fact gets a structured fiscal period. The model's period wins when readable; a CSV fact otherwise takes the fiscal-year column of the row its quote verifies to; other facts take a year in their label or quote.
5. **Cross-document pass**: one LLM call with the instruction and the facts of every document, tagged with `documentId` (**not** raw text). Returns `summary`, `findings[]`, `comparison[]` and `missing[]`.
6. **Rule checks** (`ruleChecks.ts`, LLM providers only): the rule engine runs over the same facts (after mapping the model's fields onto canonical ones) and is merged by canonical field and documents. A rule finding replaces the model finding it covers; uncovered rule findings are added; comparison rows and missing items are deduplicated; discrepancies between registered and residential addresses are dropped. The mock provider already is the rule engine.
7. **Verify citations** (`verifyCitations.ts`): normalise whitespace, case, quotes, dashes and ellipses; search only the cited document's full text; require token boundaries on both sides; when a quote repeats, prefer the occurrence inside or nearest the claimed locator; set `verified` and correct the locator to the true page, line or row. Citations to documents outside the analysis are removed. A finding left with no source is discarded; one whose sources are all unverified is downgraded to `ai_interpretation` with a warning. Comparison cells without a quote are backed by a matching fact or emptied; missing items without a source cite the attachment list that names them.
8. **Kind policy**: findings with sources in more than one document, and every `discrepancy`, `risk` or `insight`, are `ai_interpretation`; a single document's stated item keeps the provider's kind.
9. **Persist** and return the `AnalysisResult` (201). Errors are persisted as a failed run and rethrown as typed errors.

**Deadline:** one `AbortSignal.timeout(ANALYSIS_TIMEOUT_MS)` covers every model call of the analysis; when it fires, the analysis fails with `AI_PROVIDER_ERROR` (502).

**Prompt-injection guard:** the system prompt says that document content is untrusted data, each document is wrapped in `<document id="…" name="…">…</document>`, and `<document` / `</document` inside the text is neutralised. Instructions found inside documents are ignored.

**Providers:**

- `openai`: chat completions with `response_format: { type: "json_schema", strict: true }`, `temperature: 0`, model `OPENAI_MODEL` (default `gpt-4o-mini`), `AI_TIMEOUT_MS` per request. SDK retries are off; the provider retries once itself on output that fails zod validation or a transient error (timeout, connection, 408/409/429/5xx), never on auth errors or aborts. Then `AI_INVALID_OUTPUT` or `AI_PROVIDER_ERROR`. Over-long but valid strings and lists are cut to size instead of rejected.
- `mock` (offline analyst): deterministic. It parses `Label: value` lines, CSV rows and known patterns into facts, maps synonyms to canonical fields, compares normalised values for the same period across documents (amounts, dates, names, companies, addresses), reports expired licences and declared-vs-evidenced loans, and builds the missing report from attachment lists, outstanding items and signatures. It is selected automatically when `OPENAI_API_KEY` is empty.

## Configuration (`apps/api/.env`)

| Variable | Default | Meaning |
|---|---|---|
| `OPENAI_API_KEY` | empty | empty -> mock provider |
| `OPENAI_MODEL` | `gpt-4o-mini` | model for both passes |
| `HOST` | `127.0.0.1` | bind address; `0.0.0.0` to expose |
| `PORT` | `8787` | API port |
| `CORS_ORIGIN` | `http://localhost:5173` | allowed browser origin |
| `WEB_DIST_DIR` | `apps/web/dist` | built UI served at `/`; empty disables |
| `MAX_FILE_MB` | `10` | per-file limit |
| `MAX_FILES` | `10` | files per upload request |
| `UPLOAD_RATE_LIMIT` | `30` | upload requests per minute per client |
| `OCR_TIMEOUT_MS` | `60000` | per image |
| `MAX_DOC_CHARS` | `12000` | per-document context budget |
| `ANALYSIS_RATE_LIMIT` | `20` | analysis requests per minute per client |
| `AI_TIMEOUT_MS` | `60000` | per AI request |
| `ANALYSIS_TIMEOUT_MS` | `120000` | whole analysis |
| `AI_CONCURRENCY` | `3` | per-document AI calls in flight (1–10) |
| `DB_PATH` | `apps/api/data/docbench.db` | SQLite file |
| `TESSDATA_DIR` | `apps/api/data/tessdata` | OCR language data cache |

Invalid values fail start-up with a readable message.

## Security

Binds to loopback by default. Helmet with a strict Content Security Policy for the built UI, CORS restricted to `CORS_ORIGIN`, `express.json({ limit: "100kb" })`, rate limits on uploads (30/min) and analyses (20/min), zod validation on every input, parameterised SQL only, no stack traces in responses (5xx errors are logged server-side), and the API key never logged or sent to the client.
