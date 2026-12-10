# Demo recording script (5–6 minutes)

A step-by-step script for recording the DocBench walkthrough. Times are targets, not hard limits. Lines in quotes are what to say; keep it conversational.

## Before you record

- [ ] Restart both servers so the logs are clean: stop `npm run dev` (Ctrl+C), then run it again from the repo root.
- [ ] Optional clean slate: **with the server stopped**, delete `apps/api/data/docbench.db`, `docbench.db-wal` and `docbench.db-shm`. Keep `apps/api/data/tessdata` so OCR does not download its language data again.
- [ ] `OPENAI_API_KEY` is set in `apps/api/.env`, and the sidebar foot shows **AI analysis on** (not "Offline analyst").
- [ ] Run one warm-up analysis off-camera (upload the PNG, run any preset) so OCR and the API are warm. If you reset the database, reset it again after the warm-up, or delete the warm-up documents in the table.
- [ ] Browser zoom at 100–110%, one window, other tabs closed, notifications off.
- [ ] Open `http://localhost:5173` on the **Case review** page.
- [ ] Have the `test-files` folder open in Finder next to the browser (`valid/` and `invalid/` visible).
- [ ] Have the editor open on the repo with the file tree visible, and a terminal in the repo root.
- [ ] If `test-files/invalid/too-large-25mb.txt` is missing, run `python3 test-files/generate.py test-files`.

---

## 0:00 – 0:30 · Intro

On screen: the Case review page, empty.

> "Hi, I'm Harshid. This is DocBench, my submission for the multi-document intelligence workbench.
> The problem: a credit or KYC analyst gets a bundle of documents for every case, an application form, a licence, financial statements, a bank statement, and checks them against each other by hand. It's slow and it's easy to miss things.
> DocBench lets them upload the bundle, say what to check in plain English, and get a structured answer where every finding points to the exact quote in the exact document, and is labelled as a fact or as an AI interpretation."

## 0:30 – 0:50 · Setup proof

On screen: the terminal with `npm run dev` running.

> "Setup is just `npm install` and `npm run dev`. There's no Docker and no database server. It's SQLite through Node's built-in driver, and the file is created on first start. Without an API key it falls back to an offline, rule-based analyst, so everything runs anywhere. Today I have an OpenAI key set, so the sidebar says AI analysis on."

Point at **AI analysis on** in the sidebar foot.

## 0:50 – 1:40 · Upload and rejections

1. Click **Upload documents** (or drag onto the Documents card). From `test-files/valid/` select all files **except** `04b-bank-statement-scan.jpg`: `01` to `04` (PNG), `05`, `06`, `07`.

> "These are synthetic documents for one loan application: a PDF form, a text licence, a CSV of audited financials, a scanned bank statement that goes through OCR, a KYC note in Markdown, a second company's financials, and a 550 KB lending policy to test large documents."

2. While they upload, drag in from `test-files/invalid/`: `fake-pdf-actually-text.pdf`, `corrupted-truncated.pdf`, `unsupported-archive.zip`, `empty-file.pdf`, `blank-unreadable-image.png` (and `too-large-25mb.txt` if generated).

> "And a few bad files on purpose."

3. Point at the documents table: name, type, length, size.
4. Click **View details** on the amber line at the foot of the card.

> "Every bad file gets its own reason, and the good ones in the same batch still go through. The fake PDF is really text, so it's a type mismatch; we check magic bytes, not the extension. The truncated PDF is unreadable, the zip isn't supported, the empty file is empty, and the blank image has no readable text."

Click **Hide details**.

## 1:40 – 2:00 · Select and run

1. Show the select-all checkbox: all seven documents are ticked.

> "New uploads are selected automatically. I can untick anything I don't want in scope."

2. Click the **Inconsistencies** preset. The text box fills with *"Identify inconsistencies between the application form and supporting documents"*.
3. Click **Analyse**.

> "It reads each document on its own first and extracts facts with quotes, then runs a second pass that only compares those tagged facts, so values never get attributed to the wrong file. Then deterministic rule checks run over the same facts as a safety net, and every quote is checked against the stored text."

While it runs (about 30–45 seconds), point at the progress steps.

## 2:00 – 2:30 · Summary

On screen: **Summary** tab.

> "The summary is the consolidated answer, and it's tagged as an interpretation, because it's the model's reasoning.
> Here are the findings by severity, and this is the number I care most about: citations verified. Every quote was found in the document it claims to come from. Seven documents analysed, and only the relevant passages of the large policy were read; the warning below says exactly how much."

Point at **Citations verified N of M**, then the truncation warning.

## 2:30 – 3:20 · Discrepancies and the source viewer

1. Click the **Discrepancies** tab.

> "Each finding has a severity, a tag saying whether it's a fact or an interpretation, the detail, and source chips. Anything that compares two documents or judges a risk is an interpretation. A single document's own statement, like an unsigned declaration, is a fact."

2. Click the **High** severity filter, then **All** again.
3. On the **licence number** finding, click the form's source chip.

> "Clicking a source opens the document and highlights the exact quote. The form says TL-2024-55812..."

4. Click the licence's source chip on the same finding.

> "...and the licence says 55821. The last two digits are transposed. That's exactly the kind of thing that slips past a human."

5. On the **revenue** finding, click the financial statements chip.

> "For revenue it opens the CSV at row 5, the FY2025-26 audited figure, 1.92 crore against 2.40 crore declared. Comparisons are period-aware, so it never compares this year's declared figure with last year's row."

Press **Esc** to close the viewer.

## 3:20 – 3:40 · Comparison

Click the **Comparison** tab.

> "The comparison table puts each field side by side across documents, with a status per row: match, mismatch, partial, or single source. Every cell links to its quote."

## 3:40 – 4:00 · Missing info and Key values

1. Click **Missing info**.

> "Missing information: the GST certificate is listed as an attachment and the KYC note says it hasn't been received, and the applicant signature is missing on the form."

2. Click **Key values**.

> "And key values per document, each with its quote and location, so the analyst can see what was extracted from each file on its own."

## 4:00 – 4:20 · Copy and History

1. Click **Copy** (Copy as Markdown). The toast says *Copied as Markdown*.

> "This copies a clean Markdown report for a case note. There's also a JSON option with the full structured result."

2. Click **History** in the sidebar, then click the analysis row.

> "Every analysis is stored, so it can be reopened exactly as it was shown."

## 4:20 – 4:40 · Financial position (brief)

1. Back on **Case review**, untick everything except `03-financial-statements.csv` and `05-competitor-financials.csv` (and optionally the form).
2. Click the **Financial position** preset, then **Analyse**.

> "The same workbench handles a different question. This compares the two companies' financials side by side, and it knows they're different companies, so it doesn't call their differences discrepancies."

While it runs, move on to the code. Come back to the Comparison tab for a few seconds when it finishes.

## 4:40 – 5:30 · Code tour

In the editor:

1. **Monorepo layout**: `apps/api`, `apps/web`, `packages/shared`.
   > "Three workspaces. The shared package is a zod contract that both the API and the UI validate against, so they can't drift apart."
2. `packages/shared/src/schemas.ts`: scroll to `FindingSchema` and `kind`.
3. `apps/api/src/ingestion/`: `validate.ts` (magic bytes), `extractors/`, `ingest.ts`.
   > "Ingestion validates by content, extracts text with page, line or row locators, chunks it, and never writes the file to disk."
4. `apps/api/src/analysis/pipeline.ts`: scroll through the numbered steps.
   > "Per-document pass, fiscal periods, cross-document pass on facts only, rule checks, then verification."
5. `analysis/verifyCitations.ts`.
   > "Quotes must match on whole tokens in the cited document, nearest to the location the model claimed, and the locator gets corrected."
6. `analysis/ruleChecks.ts`.
   > "The rule engine runs over the model's facts and is merged by field and documents, so each issue appears once."
7. Terminal: run `npm test`.
   > "There are about 170 tests: an end-to-end test that uploads the sample case and asserts every expected finding with verified sources, plus validation, extractors, citation checks, rule merging, periods, the OpenAI provider with a fake client, and the UI logic."

## 5:30 – 5:50 · README, commits, AI disclosure

1. Open `README.md`, scroll the headings: setup, architecture, sample documents, testing, completed functionality, known limitations, security, productionisation.
   > "The README covers the architecture, the assumptions, an honest list of limitations, security, and how I'd take it to production."
2. Terminal: `git log --oneline | head -20`.
   > "The history is small, step-by-step commits mapped to the task list in docs/TASKS.md."
3. Scroll to **AI development tools disclosure**.
   > "I used Claude Code as a pair-programming tool. The design decisions listed here, like the two-pass design, the rule-check safety net and strict citation verification, were mine."

## 5:50 – 6:00 · Close

> "So that's DocBench: upload a case, ask a question, and get findings you can trust because every one of them points to its evidence. Thanks for watching."

---

## If something goes wrong on camera

- **Sidebar says "Offline analyst":** the key is not loaded. Keep going; the offline analyst produces the same core findings for the sample case. Mention it.
- **Analysis takes longer than a minute or fails:** say "the analysis has a two-minute deadline and fails with a clear error rather than hanging", then click **Re-run**.
- **The PNG is slow to show Ready:** OCR is warming up; keep talking about the other documents.
