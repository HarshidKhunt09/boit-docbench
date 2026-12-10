# Architecture decisions

Short records of the main design choices. Each one lists the context, the decision and its consequences.

## ADR-001: Two-pass analysis (per-document, then cross-document on facts)

- **Context:** Merging every document's raw text into one prompt blurs document boundaries. The model then attributes values to the wrong file and quietly drops the less prominent documents.
- **Decision:** First run one call per document that returns a summary and quoted, located `facts[]`. Then run one cross-document call that receives only those facts, tagged with their `documentId`, plus the instruction.
- **Consequences:** Provenance is preserved by construction, and the per-document calls run in parallel. The cost is N+1 model calls per analysis. The cross-document pass also cannot see text that the per-document pass did not extract as a fact.

## ADR-002: Verify every citation against stored text

- **Context:** LLMs can paraphrase or invent quotes, and analysts need evidence they can trust.
- **Decision:** After the analysis, normalise each quote (whitespace, case, typographic quotes) and look for it in the cited document's full stored text only (see ADR-011 for how strictly). Set `verified` and correct the locator. Findings whose sources are all unverified are kept, but they are downgraded to `ai_interpretation`.
- **Consequences:** Fabricated quotes are visible in the UI and never presented as facts. Verification proves that a quote exists, not that the reasoning built on it is correct.

## ADR-003: Explicit fact vs interpretation labelling

- **Context:** The brief asks the product to separate what a document says from what the AI concludes.
- **Decision:** Add `kind: extracted_fact | ai_interpretation` to every finding in the shared contract. The pipeline sets it by policy rather than trusting the model: any finding with sources in more than one document, and any `discrepancy`, `risk` or `insight`, is an interpretation; a single document's stated item (for example an unsigned declaration) is a fact; anything without a verified quote is an interpretation. The summary is always an interpretation. The UI shows a distinct tag for each kind and an "Unverified" tag on citations that were not found.
- **Consequences:** The distinction is consistent across providers and can be checked in the API, exports and UI. Most findings are interpretations by design, because comparing documents is reasoning, even when each side is a verified quote.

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

## ADR-008: Workbench UI with click-to-source (superseded in layout by ADR-012)

- **Context:** Analysts need to check evidence quickly. A chat transcript makes structured results and side-by-side checking awkward.
- **Decision:** Structured, tabbed results (summary, discrepancies, comparison, missing, key values) instead of a chat. Every citation is a chip that opens the document in a source viewer and highlights the quote. The first version used three panes (documents, results, viewer).
- **Consequences:** Results are scannable and each one can be checked in one click. The three-pane layout was later replaced (ADR-012).

## ADR-009: Deterministic rule checks as a safety net over LLM facts

- **Context:** In end-to-end runs the model sometimes missed high-stakes issues (a transposed licence number, undisclosed loans), compared figures from different years, or compared a registered address with a residential one. A second, larger prompt would not make this reliable.
- **Decision:** After the LLM cross-document pass, run the deterministic rule engine (the offline analyst's `crossCheck`) over the same per-document facts, after mapping the model's field names onto canonical ones. Merge by canonical field and the documents involved: when a rule finding covers a model finding, the rule finding replaces it; rule findings the model missed are added; comparison rows and missing items are deduplicated the same way. Model "discrepancies" between fields that must never be compared are dropped. Rule metadata never reaches the model or the UI.
- **Consequences:** Each issue is reported once, and the core checks no longer depend on the model noticing them. The rules only know the fields they were written for, so they add coverage, not general understanding. The model's summary text is not rewritten, so it can still mention a point the merge removed.

## ADR-010: Period-aware financial comparisons

- **Context:** The financial statements hold two fiscal years. Comparing the declared FY2025-26 revenue with the first revenue row found (FY2024-25) produces a wrong figure in a high-severity finding.
- **Decision:** Every fact carries a structured `period` (`FY2025-26`). The model's period wins when readable; a CSV fact otherwise takes the fiscal-year column of the row its quote verifies to (not the row the model claimed); other facts take a year written in their label or quote. Amounts are compared only within the same period. When the other document has no figure for the same period, the result is a low-severity insight saying so, not a discrepancy. Document order is never used to choose between undated values; when no period is asked for, the latest one is used.
- **Consequences:** Revenue, net profit, debt and employee findings cite the matching audited row (for example row 5 for FY2025-26 revenue). Several undated values for the same field are treated as ambiguous and not compared.

## ADR-011: Citation verification on token boundaries, nearest the claimed locator

- **Context:** Plain substring matching verified `500000` inside `17500000` and `TL-1` inside `TL-12`, and when a short quote (a CSV value) appeared on several rows, the first occurrence won, so the locator could be corrected to the wrong row.
- **Decision:** A match must not be glued to a letter or digit on either side. When a quote occurs more than once, the occurrence inside the claimed locator's range wins, then the one nearest to it, then the first. The web viewer applies the same rules when it highlights a quote.
- **Consequences:** "Verified" means the exact token sequence exists in the cited document near where the model said it was. Locators point at the right row or line. A quote that only exists as part of a longer number is reported as unverified.

## ADR-012: Navigation sidebar and documents table

- **Context:** The three-pane layout put documents, recent analyses, results and the viewer side by side. It was cramped on laptops, truncated file names, and mixed navigation with content.
- **Decision:** A left navigation with two pages behind hash routes (`#/case`, `#/history`), no router dependency. Case review is a single column of three cards: a documents table (select-all, full names, type, length, size, added, view/remove, one collapsed notice for refused files), the instruction composer, and the results. History is its own table page. The source viewer is a slide-over panel at every width.
- **Consequences:** Each page has one job, names and metadata are readable, and reload and back/forward work. Results sit below the documents, so the page scrolls; opening a history row scrolls to them.
