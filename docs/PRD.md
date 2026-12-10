# PRD: DocBench, a multi-document intelligence workbench

## 1. Problem

Credit, onboarding and compliance analysts receive a bundle of documents for every case: an application form, licences, financial statements, bank statements and KYC notes. Today they cross-check those documents by hand. They ask whether the names match, whether the declared revenue agrees with the audited accounts, and what is missing. This is slow, inconsistent and easy to get wrong, and the reviewer cannot always say *which document* a conclusion came from.

## 2. Goal

Let an analyst upload several documents, describe the check they want in plain English, and get back a **structured, source-cited** result they can trust and copy into a case note.

## 3. Users

| User | Need |
|---|---|
| Credit analyst | Compare an application against its supporting documents and see the discrepancies |
| Compliance / KYC officer | Find mismatched names, addresses and licence details, and anything missing |
| Relationship manager | Get a quick consolidated summary or a side-by-side financial comparison of two companies |

## 4. Scope

### In scope (v1)
1. Upload multiple documents (up to 10 per request, 10 MB each).
2. Supported formats: **PDF** (text layer), **TXT / Markdown**, **CSV**, and **PNG / JPG** read by OCR.
3. Extract each document's content and keep its boundaries and location markers (page, line, row).
4. Accept a free-text analysis instruction, with one-click example instructions.
5. Analyse **each document independently**, then **across documents**.
6. Show results as:
   - a consolidated summary
   - a structured comparison table (field × document)
   - a list of discrepancies, with severity
   - a missing-information report
   - key-value extraction for each document
7. Every finding names its source documents, with a location and the exact quote.
8. Every finding is labelled **Extracted fact** (found verbatim in a document) or **AI interpretation** (a reasoned conclusion).
9. The backend checks every quote against the stored text. A quote that is not found is marked *unverified*, never silently trusted.
10. Copy the output as Markdown, or as JSON.
11. Reject invalid files gracefully, with a reason per file. Other files in the batch still succeed.
12. Persist documents, analyses and findings in a relational database (SQLite).
13. Work with OpenAI, or with a deterministic mock provider when no API key is set.

### Out of scope (v1)
Authentication and multi-tenancy, DOCX/XLSX, handwriting OCR, background job queue, vector search, document editing, export to PDF.

## 5. User flow

1. Open the app. The left pane shows "Case documents" and an upload drop zone.
2. Drop files. Each file shows a status: *Reading…*, then **Ready** (pages, characters, format) or **Rejected** (reason).
3. Tick the documents to include. Type an instruction, or pick an example chip.
4. Click **Analyse**. A step indicator shows the per-document pass, then the cross-document pass, then the citation check.
5. Results appear in tabs: Summary · Discrepancies · Comparison · Missing · Key values.
6. Click any source chip. The right pane opens that document and highlights the cited quote.
7. Click **Copy Markdown** or **Copy JSON**.
8. Past analyses are listed and can be reopened.

## 6. Functional requirements

| ID | Requirement | Acceptance |
|---|---|---|
| F1 | Multi-file upload | 7 sample files upload in one action |
| F2 | ≥2 formats | PDF, TXT, MD, CSV, PNG, JPG accepted |
| F3 | Extraction with locators | PDF → pages, TXT → lines, CSV → rows, image → OCR text |
| F4 | Free-text instruction | 5–2000 characters, validated on both client and server |
| F5 | Per-document + cross-document analysis | The result contains `perDocument[]` and cross-document `findings[]` |
| F6 | Structured output | The AI response is validated against a schema. Invalid output → retry once → clear error |
| F7 | Provenance | Every finding has ≥1 source (`documentId`, locator, quote, verified) |
| F8 | Fact vs interpretation | Every finding has `kind: extracted_fact | ai_interpretation` |
| F9 | Copy | Markdown and JSON copy, with a toast confirmation |
| F10 | Invalid files | Empty, spoofed extension, corrupted, oversized, unsupported, unreadable image → per-file rejection with code + message |
| F11 | Large documents | Chunked. Only relevant chunks are sent, within a budget. The user is warned when content was truncated |
| F12 | History | Analyses are stored and can be reopened |

## 7. Non-functional requirements

- **Security:** file type checked by magic bytes, size and count limits, random storage names, no user-supplied paths, no execution of content, prompt-injection guard (document text is treated as data), API key server-side only, rate limit, Helmet headers.
- **Reliability:** an AI timeout or invalid output gives a typed error, never a crash. The mock provider is always available.
- **Usability:** the main flow works without reading docs. Empty, loading and error states everywhere. Keyboard accessible.
- **Runs anywhere:** `npm install && npm run dev`. No Docker, no database server, no key needed.

## 8. Success criteria (with the sample case)

Uploading the samples in `test-files/valid` and running "Identify inconsistencies between the application form and supporting documents" must surface at least:

- Licence number mismatch: TL-2024-55812 (form) vs TL-2024-55821 (licence)
- Revenue mismatch: ₹2.40 Cr declared vs ₹1.92 Cr audited
- Address / PIN mismatch: 411001 vs 411002
- Name variation: Priya Raman vs Priya R. Raman; company "Northwind Bakery" vs "Northwind Bakeries"
- Trade licence expired (31 Mar 2026) before the application date (04 Nov 2026)
- "Existing loans: None" contradicted by EMI debits to Kestrel Finance and by audited total debt
- Missing: GST certificate, applicant signature
- Employee count mismatch: 42 vs 38

All of them with correct document citations.
