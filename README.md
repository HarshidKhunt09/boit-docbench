# DocBench: multi-document intelligence workbench

DocBench lets an analyst upload a bundle of case documents (PDF, TXT/Markdown, CSV, PNG/JPG), describe the check they want in plain English, and get back a structured, source-cited result: a consolidated summary, a discrepancy list with severity, a field-by-document comparison table, a missing-information report and key values per document. Every finding names the document, location and exact quote it came from, and is labelled as an **extracted fact** or an **AI interpretation**. The backend checks every quote against the stored document text before the result is shown. The target user is a credit, onboarding or KYC analyst who cross-checks an application against its supporting documents by hand today.

Design documents: [`docs/PRD.md`](docs/PRD.md), [`docs/BACKEND.md`](docs/BACKEND.md), [`docs/FRONTEND.md`](docs/FRONTEND.md), [`docs/DESIGN-SYSTEM.md`](docs/DESIGN-SYSTEM.md), [`docs/TASKS.md`](docs/TASKS.md), [`docs/DECISIONS.md`](docs/DECISIONS.md), [`docs/DEMO.md`](docs/DEMO.md).

---

## 1. Setup instructions

Requirements: **Node.js 22.5 or later** (`node:sqlite` is built in from 22.5; `.nvmrc` pins 24). No Docker, no database server, and no API key are needed.

```bash
npm install                        # also builds packages/shared (postinstall)

cp .env.example apps/api/.env      # optional: set OPENAI_API_KEY here to use OpenAI

npm run dev                        # open http://localhost:5173  (API on http://localhost:8787)
```

Production-style run (one process, one port):

```bash
npm run build                      # shared -> api (apps/api/dist) -> web (apps/web/dist)
npm start                          # open http://localhost:8787  (the API serves the built UI)
```

| Command | What it does |
|---|---|
| `npm run dev` | Builds `shared`, then starts the API (`tsx watch`) and the web app (Vite) together. Vite proxies `/api` to `:8787`. |
| `npm test` | Builds `shared`, then runs the Vitest suites in `apps/api` and `apps/web`. |
| `npm run typecheck` | Strict TypeScript checks across `shared`, `api` (including tests) and `web`. |
| `npm run build` | Builds `shared`, then `api` (to `apps/api/dist`), then `web` (Vite bundle in `apps/web/dist`). |
| `npm start` | Runs the built API from `apps/api/dist`. If `apps/web/dist` exists it is served at `/`. |

Notes:

- **Database:** SQLite through Node's built-in `node:sqlite` (WAL mode). The file is created automatically at `apps/api/data/docbench.db`, which is git-ignored.
- **Provider:** with `OPENAI_API_KEY` set, analysis uses OpenAI (`gpt-4o-mini` by default) and the sidebar shows **AI analysis on**. With the key empty, the API uses a deterministic, rule-based **offline analyst** (the sidebar shows **Offline analyst**). The UI never shows the model name.
- **OCR:** the first image upload downloads the Tesseract English language data (about 10 MB) once into `apps/api/data/tessdata/`. Later image uploads work offline.

### `.env.example`

Copy it to `apps/api/.env`. Never commit real keys. Every variable is optional; an empty value means the default.

| Variable | Default | Meaning |
|---|---|---|
| `OPENAI_API_KEY` | empty | Empty: offline rule-based analyst. Set: OpenAI structured output. |
| `OPENAI_MODEL` | `gpt-4o-mini` | OpenAI model for both analysis passes. |
| `HOST` | `127.0.0.1` | Interface the API binds to. Loopback by default; `0.0.0.0` accepts connections from other machines. |
| `PORT` | `8787` | API port (and the UI port after `npm start`). |
| `CORS_ORIGIN` | `http://localhost:5173` | Origin allowed to call the API in development. |
| `WEB_DIST_DIR` | `apps/web/dist` | Built web app served at `/`. Set to an empty value to disable. |
| `MAX_FILE_MB` | `10` | Per-file upload limit. |
| `MAX_FILES` | `10` | Files per upload request (the UI splits bigger drops into batches). |
| `UPLOAD_RATE_LIMIT` | `30` | Upload requests per minute per client. |
| `OCR_TIMEOUT_MS` | `60000` | Time limit for reading one image. |
| `MAX_DOC_CHARS` | `12000` | Per-document context budget sent to the model. |
| `ANALYSIS_RATE_LIMIT` | `20` | Analysis requests per minute per client. |
| `AI_TIMEOUT_MS` | `60000` | Time limit for one AI request. |
| `ANALYSIS_TIMEOUT_MS` | `120000` | Deadline for a whole analysis (all AI requests together). |
| `AI_CONCURRENCY` | `3` | Per-document AI requests running at the same time. |
| `DB_PATH` | `apps/api/data/docbench.db` | SQLite file. |
| `TESSDATA_DIR` | `apps/api/data/tessdata` | Cache for the OCR language data. |

Invalid values (for example `PORT=abc`) stop the server at start-up with a readable message.

---

## 2. UI overview

The app has a navigation sidebar with two pages, behind hash routes so reload and back/forward work:

- **Case review** (`#/case`): the working page.
- **History** (`#/history`): a table of past analyses (instruction, documents, findings, analyst, when). Clicking a row reopens the result on Case review. The sidebar shows the count, and its foot shows the analyst status: **AI analysis on**, **Offline analyst**, or **Can't reach the server** with a retry.

The Case review page has a header with the one primary action (**Upload documents**) and three cards:

1. **Documents.** A table with select-all, the file name, type, length (pages for PDFs, characters otherwise), size, when it was added, and view/remove actions. Files can be dropped anywhere on the card; upload progress rows appear at the top. Files that could not be used collapse into one amber line at the foot of the card (*"N files couldn't be used"*); **View details** lists each file with its reason. Newly uploaded documents are selected automatically (up to 10).
2. **Instruction.** A text box (5 to 2,000 characters), five preset chips, the reason **Analyse** is disabled when it is, and `⌘/Ctrl + Enter` to run. While a run is in flight, progress steps show *Reading documents → Cross-checking → Verifying citations* (timed client-side; the request is a single call).
3. **Results.** The instruction, run metadata, **Re-run** and a **Copy** split button (**Copy as Markdown**, **Copy as JSON**), then five tabs:
   - **Summary**: the consolidated answer (tagged Interpretation), findings by severity, citations verified (*N of M* with a meter), documents analysed and passages read, duration, and any warnings (for example a truncated large document).
   - **Discrepancies**: every finding with severity, a **Fact** or **Interpretation** tag, detail, confidence and source chips. Filters by severity and by kind.
   - **Comparison**: a field-by-document table with a match / mismatch / partial / single-source status per row; each cell links to its source.
   - **Missing info**: items expected but not provided, with the reason and the quote that shows they were expected.
   - **Key values**: the facts extracted from each document, each with its quote and locator.

Clicking any **source chip** opens the **source viewer**, a slide-over panel on the right that shows the document by page, line block or row, scrolls to the cited text and highlights it. Unverified citations carry an amber **Unverified** tag. Esc or the scrim closes the panel.

### Preset instructions

These are copied from `apps/web/src/components/InstructionPanel/presets.ts`.

| Preset | Instruction |
|---|---|
| Compare all | Compare information across all documents |
| Inconsistencies | Identify inconsistencies between the application form and supporting documents |
| Dates & obligations | Extract key dates, obligations, financial values and missing information |
| Financial position | Compare the financial position of the companies |
| Names, addresses & licences | Highlight discrepancies in names, addresses, licence details or revenue figures |

A five-minute walkthrough with exact clicks is in [`docs/DEMO.md`](docs/DEMO.md).

---

## 3. Sample synthetic documents

All people, companies, numbers and IDs are fictional. The files are generated by `test-files/generate.py`. Run `python3 test-files/generate.py test-files` to rebuild them, including the 25 MB oversized file, which is git-ignored and not committed.

| File | Format | Role in the case (loan application NWB-2026-118, Northwind Bakery) |
|---|---|---|
| `valid/01-loan-application-form.pdf` | PDF, 2 pages, text layer | Applicant's declared details (p.1), financials, loan request and unsigned declaration (p.2) |
| `valid/02-trade-licence.txt` | Text | Municipal trade licence: number, holder, premises, validity |
| `valid/03-financial-statements.csv` | CSV | Audited revenue, profit, debt and employees for FY2024-25 and FY2025-26 |
| `valid/04-bank-statement-scan.png` | Image (OCR) | Scanned bank statement showing EMI debits to Kestrel Finance |
| `valid/04b-bank-statement-scan.jpg` | Image (OCR) | The same statement as JPEG, to show the second image format |
| `valid/05-competitor-financials.csv` | CSV | Second company (Harbor Lane Foods), for the financial-position preset |
| `valid/06-kyc-note.md` | Markdown | KYC officer's note, including an outstanding GST certificate |
| `valid/07-large-lending-policy.txt` | Text, about 550 KB | Long policy document for the chunking test. One relevant clause is buried at clause 2350-A. |

| Invalid sample | What it is | Expected result |
|---|---|---|
| `invalid/empty-file.pdf` | 0 bytes | `EMPTY_FILE` |
| `invalid/fake-pdf-actually-text.pdf` | Text named `.pdf` | `TYPE_MISMATCH` |
| `invalid/corrupted-truncated.pdf` | First third of a PDF | `UNREADABLE` |
| `invalid/binary-renamed.txt` | Binary bytes named `.txt` | `TYPE_MISMATCH` |
| `invalid/malformed.csv` | Unbalanced quotes | `UNREADABLE` |
| `invalid/unsupported-archive.zip` | ZIP | `UNSUPPORTED_TYPE` |
| `invalid/blank-unreadable-image.png` | Blank image | `NO_TEXT` |
| `invalid/too-large-25mb.txt` | 25 MB (generated) | `FILE_TOO_LARGE` |
| `invalid/..%2F..%2Fetc%2Fpasswd.txt` | Harmless text with a path-traversal file name | **Accepted** with a sanitised name (`passwd.txt`). It tests that names are never used as paths. |

The UI rejects empty, oversized and unsupported files before uploading them, with the same codes the server uses; the server checks them again.

### Expected findings for the sample case

Selecting the valid documents and running the **Inconsistencies** preset surfaces at least the following (PRD §8). The end-to-end test asserts each one with the offline analyst.

| Finding | Evidence | Sources |
|---|---|---|
| Licence number mismatch | TL-2024-55812 vs TL-2024-55821 (two digits transposed) | Form p.1 / licence line 3 |
| Revenue mismatch | INR 2,40,00,000 declared vs 19,200,000 audited (FY2025-26) | Form p.2 / financial statements row 5 |
| Net profit mismatch | INR 31,50,000 declared vs 2,450,000 audited (FY2025-26) | Form p.2 / financial statements row 6 |
| Address / PIN mismatch | Pune 411001 vs 411002 | Form p.1 / licence |
| Name variations | Priya Raman vs Priya R. Raman; Northwind Bakery vs Northwind Bakeries | Form / licence / bank statement (OCR) |
| Expired trade licence | Valid until 31 March 2026; application dated 04 November 2026 | Licence / form |
| Undeclared borrowing | "Existing loans outstanding: None" vs Kestrel Finance EMI debits and audited total debt | Form / bank statement / financial statements |
| Missing items | GST certificate not supplied; applicant signature missing | Form / KYC note |
| Employee count mismatch | 42 declared vs 38 | Form / financial statements row 9 |

---

## 4. Architecture

```
┌────────────────────────┐  /api (JSON, multipart)  ┌─────────────────────────────────────────┐
│ apps/web               │ ───────────────────────▶ │ apps/api  (Express 5, TypeScript, ESM)  │
│ React 19 + Vite        │ ◀─────────────────────── │ helmet · CORS · rate limits · zod       │
│ Case review / History  │  types: @docbench/shared │ serves apps/web/dist after a build      │
└────────────────────────┘                          └──────┬──────────────────────┬───────────┘
                                                           │ POST /documents      │ POST /analyses
                                                           ▼                      ▼
                              ┌──────────────────────────────┐  ┌──────────────────────────────────┐
                              │ Ingestion pipeline           │  │ Analysis pipeline                │
                              │ validate (size, magic bytes) │  │ select context per document      │
                              │ → extract (pdf/text/csv/OCR) │  │ → per-document facts (≤3 at once)│──▶ LlmProvider
                              │ → segments with locators     │  │ → fiscal period on every fact    │    openai | mock
                              │ → chunks (~2,000 chars)      │  │ → cross-document pass on facts   │
                              └──────────────┬───────────────┘  │ → rule checks merged (safety net)│
                                             │                  │ → verify citations → persist     │
                                             ▼                  └────────────────┬─────────────────┘
                              ┌──────────────────────────────────────────────────────────────────┐
                              │ SQLite via node:sqlite  (apps/api/data/docbench.db)              │
                              │ documents · document_segments · chunks · analyses ·              │
                              │ analysis_documents · findings · finding_sources                  │
                              └──────────────────────────────────────────────────────────────────┘
```

### Monorepo layout

```
boit-docbench/
  packages/shared/src/schemas.ts   zod contract: documents, findings, analysis result, errors, limits
  apps/api/src/
    index.ts, app.ts, config.ts    start-up (HOST/PORT), express app (exported for tests), env parsing with zod
    db/                            schema.sql, client (WAL), repositories
    http/                          routes (documents, analyses, health), upload + error middleware,
                                   webApp.ts (built UI + CSP)
    ingestion/                     validate.ts, extractors/{pdf,text,csv,image}.ts, chunk.ts, ingest.ts
    analysis/                      selectContext.ts, prompts.ts, pipeline.ts, periods.ts, ruleChecks.ts,
                                   verifyCitations.ts, providers/{openai,mock,jsonSchemas,types}.ts,
                                   providers/mock/{extractFacts,crossCheck,fields}.ts (the rule engine)
    lib/                           normalize (amounts, dates, names), concurrency, errors, logger, ids
  apps/api/test/                   vitest + supertest
  apps/web/src/
    App.tsx                        navigation, Case review and History pages, source viewer slide-over
    api/client.ts                  typed fetch/XHR wrapper, parses responses with the shared schemas
    state/useWorkbench.ts          reducer: documents, selection, uploads, rejections, analysis, viewer, history
    components/                    Shell/, DocumentsPanel/, InstructionPanel/, Results/, History/,
                                   SourceViewer.tsx, ui/
    lib/                           markdown.ts (export), highlight.ts (quote matching), format.ts
  test-files/                      synthetic valid and invalid documents + generate.py
  docs/                            PRD, backend, frontend, design system, tasks, decisions, demo script
```

### Upload flow (`POST /api/documents`)

1. Multer receives the files **in memory**. A bounded storage engine keeps at most `MAX_FILE_MB` per file; a bigger file is drained, not buffered, and becomes a per-file `FILE_TOO_LARGE`. Files beyond `MAX_FILES` become per-file `TOO_MANY_FILES`. Nothing is written to disk.
2. Each file is validated on its own: not empty, within the size limit, extension in the allow-list, magic bytes agree with the extension, and text files contain no NUL bytes and are valid UTF-8.
3. The matching extractor turns the file into located text. A PDF gives one segment per page (`p.N`, through `unpdf`). TXT and MD give blocks of up to 40 lines (`lines A–B`, with exact `line N` on quotes). A CSV gives one segment per row (`row N`, where the header is row 1). An image goes through Tesseract OCR (`ocr`); it is rejected if no text is found or confidence is below 40, and gets a warning below 70.
4. Text is split into chunks of about 2,000 characters, and each chunk keeps its start and end locators.
5. Segments, chunks and the SHA-256 of the original bytes are stored. Files are ingested one at a time (bounded memory and OCR load). The response is `200` with `accepted[]` and `rejected[]` (code plus message per file), even when some files are rejected.

### Analysis flow (`POST /api/analyses`)

1. **Validate** `{ instruction, documentIds }` with the shared zod schema and load the documents (`404` if any id is unknown).
2. **Select context per document.** Small documents are sent whole. For larger ones, chunks are scored by keyword overlap with the instruction (weighted 3x) plus a fixed set of identity and finance terms. The first chunk is always kept, and the highest-scoring chunks are added until `MAX_DOC_CHARS` is used up. Dropped content produces a warning.
3. **Per-document pass.** One AI call per document, at most `AI_CONCURRENCY` at once. The model sees one document, fenced in `<document id="…" name="…">`, and returns a short summary and `facts[]` (`field`, `label`, `value`, `quote`, `locator`, `period`) with canonical `snake_case` fields such as `licence_number` and `annual_revenue`. If one document fails, the analysis continues without it and says so in a warning.
4. **Fiscal periods.** Every fact gets a structured period such as `FY2025-26`: the model's period when readable, otherwise the fiscal-year column of the CSV row its quote verifies to, otherwise a year written in its label or quote. Comparisons never mix periods.
5. **Cross-document pass.** One AI call that receives the instruction and the **tagged facts** from every document, not the raw text. It returns the summary, `findings[]`, `comparison[]` and `missing[]`.
6. **Rule checks (safety net).** The deterministic rule engine runs over the same facts (field comparisons for the same period, expiry dates, declared-vs-evidenced loans, missing attachments and signatures). Its results are merged with the model's by canonical field and documents, so each issue is reported once; when both cover the same issue the rule finding wins. Model findings that compare different things (a registered with a residential address) are dropped.
7. **Verify citations.** Every quote is checked against the cited document's full stored text (see below). Findings whose sources are all unverified are kept but downgraded to `ai_interpretation` with a warning. Findings with no source in the analysed documents are discarded.
8. **Persist** the analysis, its findings and their sources, and return the `AnalysisResult` (`201`).

The whole analysis has a deadline (`ANALYSIS_TIMEOUT_MS`, 120 s) and each AI request has its own timeout (`AI_TIMEOUT_MS`, 60 s). The OpenAI provider uses strict JSON-schema output, validates it with zod, and retries once on invalid output or a transient error (timeout, connection, 408/409/429/5xx). After that it fails with a typed `AI_INVALID_OUTPUT` or `AI_PROVIDER_ERROR` (`502`). A failed run is recorded as `failed`; it never crashes the server.

### Hybrid design: LLM plus deterministic rules

- The **LLM** reads each document and extracts facts, then reasons across them. This handles varied wording and open-ended instructions.
- The **rule engine** (the same code as the offline analyst) runs over the LLM's extracted facts as a safety net. It catches the high-stakes checks the model sometimes misses or gets wrong: like-for-like fiscal-year amounts, transposed licence numbers, expired licences, undisclosed loans, missing signatures and attachments.
- The two are **merged by field and documents**, so the analyst sees one finding per issue, and the rule finding (with period-matched numbers and verified quotes) wins when both report the same thing. If rules add findings the model did not report, the summary says how many.
- Without an API key the rule engine is the whole analyst, so the app, the demo and the tests work offline.

### Citation verification

- Each quote is normalised (whitespace, case, typographic quotes and dashes, leading/trailing ellipses) and searched for in **that document's** full stored text only. A quote that exists in another file does not count.
- Matches must sit on **token boundaries**: `500000` does not match inside `17500000`, and `TL-1` does not match inside `TL-12`.
- When a quote occurs more than once, the occurrence **inside or nearest the claimed locator** wins. The locator is then corrected to the true page, `line N` or `row N`.
- The summary shows *citations verified N of M*; each unverified source chip is tagged **Unverified**.

### Facts vs interpretations

- `ai_interpretation`: anything that compares documents or judges them. Every finding with sources in more than one document, and every `discrepancy`, `risk` or `insight`, is an interpretation, whoever produced it. The consolidated summary is always an interpretation. Any finding with no verified quote is downgraded to an interpretation.
- `extracted_fact`: a single document's stated item backed by a verified quote, for example *"Signature: ____________ (not signed)"*.
- The UI shows a **Fact** tag and an **Interpretation** tag on every finding, and the Discrepancies tab can filter by kind.

### How document boundaries and provenance are preserved

- Each document is stored separately with its own segments and locators. Text from different documents is never concatenated into one prompt.
- The per-document pass sees exactly one document. The cross-document pass sees only facts tagged with their `documentId`, and citations are verified only against the cited document, so a value attributed to the wrong file is caught.
- Every `SourceRef` carries `documentId`, `documentName`, `locator`, `quote` and `verified`. Citations to document ids outside the analysis are removed with a warning.
- In the UI every source is a chip that opens the document and highlights the quote.

### Large documents

- At analysis time only the most relevant chunks are sent, within `MAX_DOC_CHARS` (12,000 characters by default). The first chunk is always included, cut to the budget if needed.
- When content is dropped, the per-document result is marked `truncated: true`, a warning names the document and how much was read, and `stats.chunksUsed` / `stats.chunksTotal` show it overall.
- `07-large-lending-policy.txt` (about 550 KB, 2,600 near-identical clauses) exercises this. An instruction about unsecured exposure still pulls in the clause 2350-A chunk (covered by a test).

---

## 5. Database schema (SQLite)

Created from `apps/api/src/db/schema.sql` on first start. Foreign keys are on; deleting a document cascades to its segments and chunks.

| Table | Columns | Purpose |
|---|---|---|
| `documents` | `id` PK, `original_name`, `format`, `mime_type`, `size_bytes`, `sha256`, `page_count`, `char_count`, `chunk_count`, `warnings_json`, `created_at` | One row per accepted upload. The name is display metadata only. |
| `document_segments` | `id` PK, `document_id` FK, `seq`, `locator`, `text` | Located text: PDF page, block of lines, CSV row, OCR text |
| `chunks` | `id` PK, `document_id` FK, `seq`, `locator_start`, `locator_end`, `text` | About 2,000-character units used for context selection |
| `analyses` | `id` PK, `instruction`, `provider`, `model`, `status` (`completed`/`failed`), `result_json`, `error`, `duration_ms`, `created_at` | One row per analysis run. Stores the full result for reopening. |
| `analysis_documents` | `analysis_id` FK, `document_id` FK, PK(`analysis_id`, `document_id`) | Which documents were in scope |
| `findings` | `id` PK, `analysis_id` FK, `category`, `severity`, `kind`, `title`, `detail`, `confidence` | Findings as rows, so they can be queried |
| `finding_sources` | `id` PK, `finding_id` FK, `document_id` FK (nullable, `SET NULL` on delete), `locator`, `quote`, `verified` | Citations, for example to query "all unverified citations" |

All SQL is parameterised. IDs are random. Findings are stored both as rows (for queries and audits) and inside `result_json` (so a past result reopens exactly as it was shown, even after a document is deleted).

---

## 6. API

Errors always have the shape `{ "error": { "code", "message", "details"? } }`. Request and response types live in `packages/shared/src/schemas.ts`.

| Method | Path | Body | Success | Returns |
|---|---|---|---|---|
| GET | `/api/health` | – | 200 | `{ ok, provider, model, limits: { maxFileMb, maxFiles, acceptedExtensions } }` |
| POST | `/api/documents` | multipart field `files` (≤ `MAX_FILES`, ≤ `MAX_FILE_MB` each) | 200 | `{ accepted: DocumentSummary[], rejected: RejectedFile[] }`, even with partial rejections |
| GET | `/api/documents` | – | 200 | `DocumentSummary[]`, newest first |
| GET | `/api/documents/:id` | – | 200 | `DocumentDetail` (summary + located segments) |
| DELETE | `/api/documents/:id` | – | 204 | – |
| POST | `/api/analyses` | `{ instruction, documentIds }` | 201 | `AnalysisResult` |
| GET | `/api/analyses` | – | 200 | `AnalysisListItem[]` (latest 100 completed) |
| GET | `/api/analyses/:id` | – | 200 | `AnalysisResult` |

| Error code | Status | When |
|---|---|---|
| `VALIDATION_ERROR` | 400 | Invalid body or parameters, bad JSON (with `details`) |
| `NO_FILES` | 400 | Upload without a `files` part |
| `TOO_MANY_FILES` | 400 | Far more files than allowed in one request (a few extra are rejected per file instead) |
| `NOT_FOUND` | 404 | Unknown document, analysis or route |
| `PAYLOAD_TOO_LARGE` | 413 | JSON body over 100 KB, or a file more than 5x the per-file limit |
| `RATE_LIMITED` | 429 | More than 30 uploads or 20 analyses per minute from one client |
| `AI_PROVIDER_ERROR` | 502 | Provider unreachable, timed out, or the analysis deadline passed |
| `AI_INVALID_OUTPUT` | 502 | Model output still invalid after one retry |
| `INTERNAL_ERROR` | 500 | Anything unexpected (no stack trace in the response) |

---

## 7. Validation and error handling

Every file is judged on its own. A rejected file never fails the rest of the batch.

| Check | Rejection code | Sample file |
|---|---|---|
| 0 bytes | `EMPTY_FILE` | `empty-file.pdf` |
| Larger than `MAX_FILE_MB` | `FILE_TOO_LARGE` | `too-large-25mb.txt` |
| More than `MAX_FILES` in one request | `TOO_MANY_FILES` | – |
| Extension not in the allow-list (`.pdf .txt .md .markdown .csv .png .jpg .jpeg`) | `UNSUPPORTED_TYPE` | `unsupported-archive.zip` |
| Magic bytes disagree with the extension, or a "text" file contains binary data or invalid UTF-8 | `TYPE_MISMATCH` | `fake-pdf-actually-text.pdf`, `binary-renamed.txt` |
| Parser fails (corrupt or password-protected PDF, malformed CSV, OCR timeout) | `UNREADABLE` | `corrupted-truncated.pdf`, `malformed.csv` |
| No extractable text (PDF without a text layer, blank image, OCR confidence < 40) | `NO_TEXT` | `blank-unreadable-image.png` |

The instruction (5 to 2,000 characters) and the document selection (1 to 10 ids) are validated with the same zod schema in the browser and on the server. The UI disables **Analyse** and shows the reason; the server returns `VALIDATION_ERROR` with details if the check is bypassed. Stored JSON is validated when it is read back, and an unreadable stored analysis is a `500`, not a client error.

---

## 8. Security considerations

- **Untrusted files.** The type is decided by magic bytes, not the extension or the client's MIME type. Size and count limits are enforced while the upload streams in. Files are processed in memory and never written to disk or executed. Only the extracted text and a SHA-256 hash are persisted.
- **File names.** The original name is percent-decoded once, stripped of any path, control and reserved characters, capped at 120 characters, and stored only as display metadata. It is never used to build a path. The `..%2F..%2Fetc%2Fpasswd.txt` sample covers this.
- **Prompt injection.** Document text is treated as data. The system prompt says so explicitly, each document is fenced in `<document id="…" name="…">` tags, and closing tags inside document text are neutralised. Citation verification and the rule checks are a second line of defence: a fabricated quote cannot pass as a verified fact.
- **Secrets.** `OPENAI_API_KEY` is read only on the server, never logged and never sent to the browser. `.env` files are git-ignored.
- **Network exposure.** The API binds to `127.0.0.1` by default; exposing it needs an explicit `HOST`.
- **HTTP hardening.** Helmet headers with a strict Content Security Policy for the built UI, CORS restricted to `CORS_ORIGIN`, a 100 KB JSON body limit, rate limits on uploads (30/min) and analyses (20/min), zod validation on every input, parameterised SQL only, and no stack traces in error responses.
- **Not yet addressed (see Productionisation).** There is no authentication or tenant isolation, no malware scanning, no encryption at rest, and document text is sent to OpenAI when a key is set.

---

## 9. Testing

```bash
npm test                              # all workspaces (builds shared first)
npm test -w @docbench/api             # API only
npm test -w @docbench/web             # web only
SKIP_OCR_TESTS=1 npm test             # offline: use a stub OCR engine instead of Tesseract
npm run typecheck && npm run build
```

The tests use the offline analyst or injected fake providers, so they need no API key. The OCR tests use real Tesseract and need the language data in `apps/api/data/tessdata` (downloaded once on first use); set `SKIP_OCR_TESTS=1` to run without network access.

**145 tests: 112 in `apps/api` (12 files), 33 in `apps/web` (4 files).**

| Suite | Tests | What it covers |
|---|---|---|
| `api/test/api.test.ts` | 27 | End to end with supertest and the offline analyst: uploads every sample in one batch (valid accepted, invalid rejected with the right code), then asserts every PRD §8 finding with verified sources, fact vs interpretation labelling, no confusion with the competitor's figures, large-document truncation and the clause 2350-A lookup, the two-company comparison, history, and error shapes (404, validation, bad JSON, oversized body, rate limits, delete). |
| `api/test/validation.test.ts` | 17 | File-name sanitising, magic-byte and UTF-8 checks, and every invalid sample rejected with its specific code. |
| `api/test/extractors.test.ts` | 15 | PDF page, text line, CSV row and OCR locators; chunking the large policy; context selection within the budget. |
| `api/test/openaiProvider.test.ts` | 10 | Strict JSON-schema requests, one retry on invalid output or transient errors, no retry on auth errors, abort signal passed through, prompt fencing, facts-only cross-document input, strict-mode schema validity. |
| `api/test/pipeline.test.ts` | 8 | Finding kind rules, documents deleted mid-run, bounded concurrency, one failed document vs all failing, the overall deadline, unsourced comparison cells and missing items. |
| `api/test/ruleChecks.test.ts` | 7 | Merging rule and model findings: one finding per field and documents, no contradictory duplicates, comparison and missing-item dedupe, unsigned form = missing signature, never comparing registered with residential address, made-up document ids ignored. |
| `api/test/verifyCitations.test.ts` | 7 | Tolerant matching, line and row correction, quotes wrapping across lines, misattributed quotes unverified, token-boundary matching, nearest occurrence to the claimed locator. |
| `api/test/periods.test.ts` | 6 | Fiscal-year normalisation, no comparison across different years, same-period matching whatever the row order, latest-period debt against "Existing loans: None". |
| `api/test/normalize.test.ts` | 5 | Indian amounts (lakh/crore, accounting negatives), dates, name/company/address variants, text normalisation. |
| `api/test/fiscalYear.test.ts` | 4 | CSV facts labelled with their row's fiscal year and compared like for like (declared FY2025-26 vs audited row 6). |
| `api/test/webApp.test.ts` | 4 | Production serving of the built UI: index.html for client routes, cached hashed assets with the CSP, API errors stay JSON, no-op without a build. |
| `api/test/config.test.ts` | 2 | Loopback default, every env var read, readable errors for invalid values. |
| `web/src/lib/highlight.test.ts` | 19 | Locating a cited quote in the source viewer: whitespace, case, quote and dash styles, token boundaries, the segment named by the locator (or the nearest one), quotes spanning segments. |
| `web/src/lib/markdown.test.ts` | 8 | Markdown export: run metadata, findings grouped by category with kind and sources, comparison table with escaped pipes, missing items and key values, JSON round trip. |
| `web/src/lib/format.test.ts` | 3 | Count formatting, server-message fallback, document length text. |
| `web/src/state/analyseBlocker.test.ts` | 3 | Why **Analyse** is disabled. |

---

## 10. Assumptions

- Users are individual analysts working on one case at a time, on a trusted machine or network. A single-user deployment with no login is acceptable for this exercise.
- Documents are mostly machine-generated: PDFs with a text layer, clean CSV and text files, and reasonably clean scans for OCR. Handwriting is out of scope.
- English-language content with Indian formatting conventions (INR/₹, lakh/crore digit grouping, `DD Mon YYYY` dates, `FY2025-26` fiscal years).
- "Inconsistency" means the same canonical field (name, licence number, address, revenue and so on) has values in two or more documents that do not match after normalisation, for the same fiscal period where amounts are involved, plus rule checks such as expiry dates and declared vs evidenced loans.
- A per-document budget of 12,000 characters is enough for the fields analysts care about in typical forms. Longer documents are handled by relevance selection, with a warning.
- `gpt-4o-mini` with strict JSON-schema output gives good quality for the cost here, with the rule checks covering its known misses. The model can be changed through `OPENAI_MODEL`.

---

## 11. Completed functionality

| Brief requirement | Status | Where / how |
|---|---|---|
| Upload multiple documents | Done | Documents card (drop or browse, batches of `MAX_FILES`); `POST /api/documents`; `ingestion/ingest.ts` |
| At least two formats | Done | PDF, TXT, MD, CSV, PNG, JPG: `ingestion/extractors/*` |
| Extract content and keep document boundaries and locations | Done | Per-document segments with `p.N` / `line N` / `row N` / `ocr`; `document_segments`, `chunks` |
| Free-text instruction with examples | Done | Instruction card with five presets; shared zod validation (5–2,000 chars) |
| Analyse each document, then across documents | Done | `analysis/pipeline.ts`: per-document facts, cross-document pass on tagged facts, rule checks |
| Consolidated summary | Done | Summary tab |
| Structured comparison table | Done | Comparison tab (field x document, status per row) |
| Discrepancy list with severity | Done | Discrepancies tab with severity and kind filters |
| Missing-information report | Done | Missing info tab |
| Key-value extraction per document | Done | Key values tab (`perDocument[].facts`) |
| Every finding cites document, location and quote | Done | `SourceRef`; source chips open the viewer and highlight the quote |
| Fact vs AI interpretation | Done | `kind` on every finding, enforced in `pipeline.ts`; Fact / Interpretation tags |
| Citations checked against the source text | Done | `analysis/verifyCitations.ts`; "Citations verified N of M"; Unverified tags |
| Copy output (Markdown and JSON) | Done | Copy split button; `web/src/lib/markdown.ts` |
| Graceful handling of invalid files | Done | Per-file rejection codes and messages; amber notice with details |
| Large documents | Done | Chunking, relevance selection within a budget, truncation warning |
| Relational persistence | Done | SQLite schema with documents, analyses, findings and sources |
| History of analyses | Done | History page; `GET /api/analyses` |
| Structured AI output with schema validation | Done | Strict JSON schema + zod, one retry, typed errors |
| Works without an API key | Done | Offline rule-based analyst selected automatically |
| Security basics | Done | Magic bytes, in-memory processing, sanitised names, prompt fencing, Helmet/CSP, rate limits, loopback bind |
| Automated tests | Done | 145 tests (see Testing) |
| README sections, sample documents, commit history | Done | This file, `test-files/`, `git log` |

---

## 12. Known limitations

- **OCR quality.** Tesseract works well on clean scans but degrades on skewed, low-resolution or noisy images. Text with confidence below 40 is rejected rather than guessed at, but partly misread values can still produce false discrepancies.
- **Scanned PDFs are rejected, not OCR'd.** A PDF without a text layer gets `NO_TEXT`. Rasterising pages for OCR was left out.
- **Analysis is one synchronous request.** With OpenAI and the full sample case it takes about 30–45 seconds. The progress steps are timed in the browser, not streamed from the server, and there is no cancellation.
- **No authentication, roles or multi-tenancy.** Everyone who can reach the instance sees every document and analysis.
- **Keyword relevance, no embeddings.** Context selection for large documents scores chunks by keywords. A relevant clause worded differently from the instruction can be dropped; the truncation warning makes this visible but does not prevent it.
- **The summary can drift from the findings.** The summary is the model's text. The rule layer can drop or replace a model finding (for example a registered vs residential address "mismatch"), but the summary may still mention it.
- **Single-source comparison rows.** The model sometimes adds comparison rows that only one document has a value for. They are kept and marked *single source* rather than hidden.
- **The offline analyst is rule-based.** It recognises `Label: value` lines, CSV metrics and a synonym map tuned to this kind of loan case. It does not generalise to arbitrary documents or open-ended questions the way an LLM does.
- **The LLM can still miss items or over-report.** Verification proves a quote exists, not that the conclusion drawn from it is right, and the rule checks only cover the fields they know.
- **SQLite is single-node.** Fine for one user or a demo, not for a multi-instance deployment. Extracted text is stored unencrypted, and original files are not kept, so they cannot be re-downloaded.
- **Formats.** DOCX, XLSX, email and multi-page TIFF are not supported.

---

## 13. How the solution would be productionised

| Area | What I would do |
|---|---|
| Identity and access | SSO (OIDC/SAML) and role-based access (analyst, reviewer, admin). Every document and analysis is scoped to a tenant and a case, with row-level authorisation checks. |
| File storage | Store originals in object storage (S3 or GCS) with KMS encryption, signed URLs, retention policies, and malware scanning before ingestion. |
| Database | Move to Postgres with migrations, connection pooling and backups. Encrypt sensitive columns. Use `pgvector` for embeddings. The repositories are the only code that touches SQL. |
| Processing | Move ingestion and analysis to a job queue with workers (BullMQ or SQS), with retries, idempotency keys and dead-letter queues. Stream real progress to the UI over SSE and support cancellation. |
| Retrieval | Hybrid retrieval (BM25 plus embeddings, with reranking) instead of keyword scoring. OCR for text-layer-less PDFs and layout-aware table extraction. |
| Data protection | Detect and redact PII before text leaves for the LLM where policy requires it, use providers with zero-retention agreements and regional hosting, and define retention and deletion workflows. |
| Auditability | An append-only audit log of uploads, analyses, views and exports. Store the prompt version, model, parameters and inputs with every analysis. |
| Quality | A labelled evaluation set of case bundles with expected findings, precision and recall per category tracked in CI, versioned prompts and models with regression gates, and analyst feedback (accept or reject per finding) to grow the rule set. |
| Observability | Structured logs, OpenTelemetry tracing across the API, workers and LLM calls, and dashboards for latency, token cost, error rate and citation-verification rate, with alerting. |
| Abuse and cost control | Per-user and per-tenant quotas, token budgets per analysis, and circuit breakers and fallbacks across LLM providers. |
| Delivery | Container images, infrastructure as code, CI/CD (typecheck, tests, build, dependency and container scanning), staged environments, and secrets in a secret manager. |

---

## 14. Development guide

### Where the main logic lives

| Concern | File |
|---|---|
| Shared contract (types, limits, error codes) | `packages/shared/src/schemas.ts` |
| Env configuration | `apps/api/src/config.ts` |
| Upload validation | `apps/api/src/ingestion/validate.ts` |
| Extractors and chunking | `apps/api/src/ingestion/extractors/*.ts`, `apps/api/src/ingestion/chunk.ts` |
| Analysis orchestration | `apps/api/src/analysis/pipeline.ts` |
| Prompts and JSON schemas | `apps/api/src/analysis/prompts.ts`, `apps/api/src/analysis/providers/jsonSchemas.ts` |
| Rule engine (offline analyst and safety net) | `apps/api/src/analysis/providers/mock/*.ts`, merged by `apps/api/src/analysis/ruleChecks.ts` |
| Fiscal periods | `apps/api/src/analysis/periods.ts` |
| Citation verification | `apps/api/src/analysis/verifyCitations.ts` |
| UI state | `apps/web/src/state/useWorkbench.ts` |
| Quote highlighting and Markdown export | `apps/web/src/lib/highlight.ts`, `apps/web/src/lib/markdown.ts` |

### Add a file format

1. Add the format and its extensions to `DOCUMENT_FORMATS` and `EXTENSION_TO_FORMAT` in `packages/shared/src/schemas.ts`.
2. In `apps/api/src/ingestion/validate.ts`, add it to `BINARY_FORMATS` (with its magic-byte MIME type) or `TEXT_MIME`.
3. Write `apps/api/src/ingestion/extractors/<format>.ts`: an `Extractor` that returns `TextUnit`s, each with a `locator` (reuse `p.N`, `line N` or `row N` where it fits, so citation verification can narrow and correct it) and a `segmentKey`. Throw `RejectionError("UNREADABLE" | "NO_TEXT", message)` for bad input.
4. Register it in `apps/api/src/ingestion/extractors/index.ts`, and add the extension to `FALLBACK_EXTENSIONS` in the web state if you want the client pre-check to know it before `/api/health` answers.
5. Add a sample to `test-files/` and a test in `apps/api/test/extractors.test.ts`.

### Add an LLM provider

1. Implement `LlmProvider` (`analyseDocument`, `analyseAcrossDocuments`) in `apps/api/src/analysis/providers/<name>.ts`. Reuse the prompts, return data that passes `PerDocumentOutputSchema` / `CrossDocumentOutputSchema`, honour the `signal` in `CallOptions`, and map failures to `AppError("AI_PROVIDER_ERROR" | "AI_INVALID_OUTPUT")`.
2. Add the name to `ProviderNameSchema` in the shared contract, add its settings to `config.ts` and `.env.example`, and select it in `providers/index.ts`.
3. The pipeline, rule checks and verification need no changes. Copy the fake-client pattern in `apps/api/test/openaiProvider.test.ts` for tests.

### Troubleshooting

- **Port busy** (`EADDRINUSE` on 8787, or Vite failing on 5173 with `strictPort`): stop the other process (`lsof -i :8787`), or change `PORT` in `apps/api/.env` (and the Vite proxy target in `apps/web/vite.config.ts`).
- **First image upload is slow or fails offline:** OCR downloads the language data into `apps/api/data/tessdata` on first use. Run once with network access; after that it is cached.
- **Reset data:** stop the server, then delete `apps/api/data/docbench.db` (and `docbench.db-wal`, `docbench.db-shm`). Keep `apps/api/data/tessdata` so OCR does not download again.
- **Cannot reach the API from another machine:** it binds to `127.0.0.1` by default. Set `HOST=0.0.0.0` (and understand there is no authentication).
- **Sidebar says "Offline analyst" although a key is set:** the key must be in `apps/api/.env` (not the repo root), and the API must be restarted.
- **`node:sqlite` not found:** use Node 22.5 or later (`nvm use`).

---

## 15. AI development tools disclosure

Built with Claude Code as a pair-programming tool (scaffolding, boilerplate, test drafting, UI implementation and review passes). Decisions I made myself:

- I chose a **two-pass design**: each document is analysed on its own first, and then a cross-document pass compares only the tagged facts. I did not use one prompt with all the text merged together, so that document boundaries and attribution survive.
- I added **deterministic rule checks as a safety net** over the LLM's extracted facts, merged with the model's findings by field and documents, so each issue is reported once and the high-stakes checks do not depend on the model noticing them.
- I made comparisons **period-aware**: every fact carries a fiscal year, and amounts are only compared for the same year, so FY2025-26 declared revenue is never checked against FY2024-25 audited figures.
- I decided that **every quote is verified against the stored text** of the cited document, strictly: whole tokens only, and the occurrence nearest the claimed locator. Unverified citations are flagged, and findings that depend only on them are downgraded instead of being trusted silently.
- I made the **fact vs interpretation labelling explicit** in the data contract (`kind`) and in the UI, with a clear policy: anything that compares documents or judges risk is an interpretation; a single document's stated item is a fact.
- I picked **SQLite through `node:sqlite`** so the project runs with zero setup: no Docker, no database server, and no native build step.
- I built a **deterministic offline analyst** so the app, the demo and the automated tests all work without an API key.
- I chose **magic-byte validation and in-memory processing**. File type is decided from content, files are never written to disk, and only the extracted text and a hash are persisted.
- I used a **shared zod contract** (`packages/shared`) for both frontend and backend validation and types, so the API and UI cannot drift apart.
- I designed the UI as a **case workbench, not a chat**: a navigation sidebar (Case review, History), a documents table, an instruction composer and tabbed results, with click-to-source on every citation.

<!-- TODO(Harshid): review and edit this section in your own words before submitting -->

---

## 16. Commit history

The work was done in small, step-by-step commits that follow the task breakdown in [`docs/TASKS.md`](docs/TASKS.md) (T01 to T25). The order is design docs, scaffold, shared contract, sample data, then API foundation, database, ingestion, providers, pipeline and tests, then the web app, end-to-end QA, review fixes for the backend and frontend, the design system and UI redesign, the navigation and documents-table layout, and finally these docs. `git log --oneline` reads as a build diary.
