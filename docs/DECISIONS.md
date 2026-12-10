# Architecture decisions

Short records of the main design choices. Each one lists the context, the decision and its consequences.

## ADR-001: Two-pass analysis (per-document, then cross-document on facts)

- **Context:** Merging every document's raw text into one prompt blurs document boundaries. The model then attributes values to the wrong file and quietly drops the less prominent documents.
- **Decision:** First run one call per document that returns a summary and quoted, located `facts[]`. Then run one cross-document call that receives only those facts, tagged with their `documentId`, plus the instruction.
- **Consequences:** Provenance is preserved by construction, and the per-document calls run in parallel. The cost is N+1 model calls per analysis. The cross-document pass also cannot see text that the per-document pass did not extract as a fact.

## ADR-002: Verify every citation against stored text

- **Context:** LLMs can paraphrase or invent quotes, and analysts need evidence they can trust.
- **Decision:** After the analysis, normalise each quote (whitespace, case, typographic quotes) and check that it is a substring of the cited document's full stored text. Set `verified` and correct the locator. Findings whose sources are all unverified are kept, but they are downgraded to `ai_interpretation`.
- **Consequences:** Fabricated quotes are visible in the UI and never presented as facts. Verification proves that a quote exists, not that the reasoning built on it is correct.

## ADR-003: Explicit fact vs interpretation labelling

- **Context:** The brief asks the product to separate what a document says from what the AI concludes.
- **Decision:** Add `kind: extracted_fact | ai_interpretation` to every finding in the shared contract. The summary is always an interpretation. The UI shows a distinct tag for each kind and an "unverified" tag on citations that were not found.
- **Consequences:** The distinction can be checked in the API, exports and UI, and the verifier enforces it. The model's own labelling can still be imperfect for borderline cases.

## ADR-004: SQLite through built-in `node:sqlite`

- **Context:** Reviewers should be able to run the project with `npm install && npm run dev`, with no Docker, no database server and no native compilation.
- **Decision:** Use Node's built-in `node:sqlite` with a plain `schema.sql` and parameterised queries in small repositories. Store findings as rows as well as in `result_json`.
- **Consequences:** Setup is zero and the data is still relational and queryable. It requires Node 22.5 or later and is single-node only. Moving to Postgres is a contained change behind the repositories.

## ADR-005: Deterministic mock provider behind an `LlmProvider` interface

- **Context:** Without an API key, the app, the demo and the tests would not run, and LLM output is not deterministic enough for assertions.
- **Decision:** Both providers implement one interface. `openai` uses strict JSON-schema output with zod validation and one retry. `mock` is a rule-based analyst (label parsing, a synonym map, normalised comparison, expiry and missing-item rules). The mock is selected automatically when `OPENAI_API_KEY` is empty.
- **Consequences:** The app works offline, and the end-to-end tests can assert the exact expected findings. The mock is tuned to this kind of case and does not generalise like an LLM.

## ADR-006: Magic-byte validation and in-memory processing

- **Context:** Uploaded files are untrusted. Extensions and client MIME types can be spoofed, and file names can contain path-traversal sequences.
- **Decision:** Decide the file type from magic bytes, and check text files for binary content. Enforce size and count limits in Multer. Process files in memory only and persist only the extracted text and a SHA-256 hash. Sanitise file names and use them only as display metadata.
- **Consequences:** There are no files on disk to leak or execute, and every rejection has a specific code. Originals cannot be re-downloaded. Production would add object storage with encryption and malware scanning.

## ADR-007: Shared zod contract between frontend and backend

- **Context:** The API and UI change in parallel, and request and response shapes drift easily.
- **Decision:** Keep all request and response schemas, enums and limits in `packages/shared`. The server validates inputs with them, and the web client parses responses with them.
- **Consequences:** There is one source of truth for types and validation rules, such as the instruction length. A contract change shows up as a typecheck failure in both apps.

## ADR-008: Three-pane workbench UI with click-to-source

- **Context:** Analysts need to check evidence quickly. A chat transcript makes structured results and side-by-side checking awkward.
- **Decision:** Use three panes: case documents, instruction and tabbed results (summary, discrepancies, comparison, missing, key values), and a source viewer. Every citation is a chip that opens the document and highlights the quote.
- **Consequences:** Results are scannable and each one can be checked in one click. The layout needs a responsive fallback, so the panes stack and the viewer becomes a drawer on small screens.
