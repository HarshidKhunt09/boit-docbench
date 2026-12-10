import { describe, expect, it } from "vitest";
import { CitationVerifier } from "../src/analysis/verifyCitations.js";

const verifier = new CitationVerifier([
  {
    id: "doc_pdf",
    name: "form.pdf",
    segments: [
      { seq: 0, locator: "p.1", text: "Applicant name: Priya Raman\nTrade licence no: TL-2024-55812" },
      { seq: 1, locator: "p.2", text: "Attachments listed: trade licence, financial statements,\nbank statement, GST certificate" },
    ],
  },
  {
    id: "doc_txt",
    name: "licence.txt",
    segments: [
      { seq: 0, locator: "lines 1–40", text: Array.from({ length: 40 }, (_, i) => (i === 8 ? "Valid until    : 31 March 2026" : `filler ${i + 1}`)).join("\n") },
      { seq: 1, locator: "lines 41–42", text: "Premises : 14 Lake View Rd\nIt’s “quoted” text" },
    ],
  },
  { id: "doc_csv", name: "fin.csv", segments: [{ seq: 0, locator: "row 1", text: "a,b" }, { seq: 1, locator: "row 2", text: "x,19200000" }] },
]);

describe("CitationVerifier", () => {
  it("verifies an exact quote and corrects the PDF page", () => {
    const s = verifier.verify({ documentId: "doc_pdf", locator: "p.2", quote: "Trade licence no: TL-2024-55812" });
    expect(s).toMatchObject({ verified: true, locator: "p.1", documentName: "form.pdf" });
  });

  it("is tolerant to whitespace, case and quote style, and finds the exact line", () => {
    expect(verifier.verify({ documentId: "doc_txt", locator: "lines 1–40", quote: "valid until : 31 march 2026" })).toMatchObject({
      verified: true,
      locator: "line 9",
    });
    expect(verifier.verify({ documentId: "doc_txt", locator: "?", quote: `It's "quoted" text` })).toMatchObject({ verified: true, locator: "line 42" });
  });

  it("matches quotes that wrap across lines", () => {
    const s = verifier.verify({ documentId: "doc_pdf", locator: "p.1", quote: "financial statements, bank statement, GST certificate" });
    expect(s).toMatchObject({ verified: true, locator: "p.2" });
  });

  it("maps CSV quotes to their row", () => {
    expect(verifier.verify({ documentId: "doc_csv", locator: "row 9", quote: "x,19200000" })).toMatchObject({ verified: true, locator: "row 2" });
  });

  it("marks altered or misattributed quotes as unverified and keeps the given locator", () => {
    expect(verifier.verify({ documentId: "doc_pdf", locator: "p.1", quote: "Trade licence no: TL-2024-55821" })).toMatchObject({
      verified: false,
      locator: "p.1",
    });
    expect(verifier.verify({ documentId: "doc_txt", locator: "line 1", quote: "Applicant name: Priya Raman" }).verified).toBe(false);
    expect(verifier.verify({ documentId: "doc_unknown", locator: "p.1", quote: "anything" }).verified).toBe(false);
    expect(verifier.verify({ documentId: "doc_pdf", locator: "p.1", quote: " " }).verified).toBe(false);
  });

  it("only matches whole numbers and tokens, never a part of a longer one", () => {
    const v = new CitationVerifier([
      { id: "csv", name: "fin.csv", segments: [{ seq: 0, locator: "row 1", text: "metric,value" }, { seq: 1, locator: "row 2", text: "revenue,17500000" }] },
    ]);
    expect(v.verify({ documentId: "csv", locator: "row 2", quote: "500000" }).verified).toBe(false);
    expect(v.verify({ documentId: "csv", locator: "row 2", quote: "17500000" })).toMatchObject({ verified: true, locator: "row 2" });
    expect(v.verify({ documentId: "doc_pdf", locator: "p.1", quote: "TL-2024-5581" }).verified).toBe(false);
  });

  it("picks the occurrence at or nearest to the claimed locator when a quote repeats", () => {
    const v = new CitationVerifier([
      {
        id: "csv", name: "fin.csv",
        segments: [
          { seq: 0, locator: "row 1", text: "year,metric,value" },
          { seq: 1, locator: "row 2", text: "FY2024-25,total_debt,1850000" },
          { seq: 2, locator: "row 3", text: "FY2025-26,revenue,500000" },
          { seq: 3, locator: "row 4", text: "FY2025-26,total_debt,1850000" },
        ],
      },
      {
        id: "txt", name: "notes.txt",
        segments: [
          { seq: 0, locator: "lines 1–3", text: "Status: pending\nother\nStatus: pending" },
          { seq: 1, locator: "lines 4–5", text: "x\nStatus: pending" },
        ],
      },
    ]);
    expect(v.verify({ documentId: "csv", locator: "row 4", quote: "1850000" })).toMatchObject({ verified: true, locator: "row 4" });
    expect(v.verify({ documentId: "csv", locator: "row 2", quote: "1850000" })).toMatchObject({ verified: true, locator: "row 2" });
    expect(v.verify({ documentId: "csv", locator: "row 3", quote: "1850000" })).toMatchObject({ verified: true, locator: "row 2" });
    expect(v.verify({ documentId: "txt", locator: "line 3", quote: "Status: pending" })).toMatchObject({ verified: true, locator: "line 3" });
    expect(v.verify({ documentId: "txt", locator: "lines 4–5", quote: "Status: pending" })).toMatchObject({ verified: true, locator: "line 5" });
    expect(v.verify({ documentId: "txt", locator: "unknown", quote: "Status: pending" })).toMatchObject({ verified: true, locator: "line 1" });
  });
});
