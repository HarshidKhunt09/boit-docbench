import type { AnalysisResult } from "@docbench/shared";

const form = { documentId: "d1", documentName: "01-loan-application-form.pdf" };
const licence = { documentId: "d2", documentName: "02-trade-licence.txt" };

/** Small hand-written result for unit tests. Not used by the app at runtime. */
export const sampleAnalysis: AnalysisResult = {
  id: "an_1",
  instruction: "Identify inconsistencies between the application form and supporting documents",
  createdAt: "2026-12-10T10:00:00.000Z",
  provider: "mock",
  model: "mock-rules",
  documents: [
    { id: "d1", name: form.documentName, format: "pdf" },
    { id: "d2", name: licence.documentName, format: "txt" },
  ],
  summary: "The licence number and PIN code differ between the form and the licence.",
  perDocument: [
    {
      ...form,
      summary: "Loan application for Northwind Bakery.",
      truncated: false,
      facts: [
        {
          field: "licence_number",
          label: "Licence number",
          value: "TL-2024-55812",
          source: { ...form, locator: "p.1", quote: "Trade licence no: TL-2024-55812", verified: true },
        },
      ],
    },
    {
      ...licence,
      summary: "Pune trade licence, expired.",
      truncated: true,
      facts: [
        {
          field: "licence_number",
          label: "Licence number",
          value: "TL-2024-55821",
          source: { ...licence, locator: "line 3", quote: "Licence number : TL-2024-55821", verified: true },
        },
      ],
    },
  ],
  findings: [
    {
      id: "f2",
      category: "missing",
      severity: "low",
      kind: "extracted_fact",
      title: "GST certificate not received",
      detail: "KYC note lists it as outstanding.",
      confidence: 0.9,
      sources: [],
    },
    {
      id: "f1",
      category: "discrepancy",
      severity: "high",
      kind: "ai_interpretation",
      title: "Licence number mismatch",
      detail: "Digits are transposed | 812 vs 821.",
      confidence: 0.95,
      sources: [
        { ...form, locator: "p.1", quote: "Trade licence no: TL-2024-55812", verified: true },
        { ...licence, locator: "line 3", quote: "Licence number : TL-2024-55821", verified: false },
      ],
    },
  ],
  comparison: [
    {
      field: "licence_number",
      label: "Licence number",
      status: "mismatch",
      note: "Transposed digits",
      cells: [
        { documentId: "d1", value: "TL-2024-55812", source: { ...form, locator: "p.1", quote: "TL-2024-55812", verified: true } },
        { documentId: "d2", value: "TL-2024-55821", source: null },
      ],
    },
    {
      field: "gst",
      label: "GST number",
      status: "single_source",
      note: null,
      cells: [{ documentId: "d1", value: "27AAB|1234", source: null }],
    },
  ],
  missing: [
    { item: "Applicant signature", reason: "Signature box is blank.", expectedIn: "Loan application form", sources: [] },
  ],
  warnings: ["02-trade-licence.txt was truncated to the most relevant sections."],
  stats: {
    durationMs: 1234,
    documentsAnalysed: 2,
    chunksUsed: 3,
    chunksTotal: 5,
    citationsVerified: 3,
    citationsTotal: 4,
  },
};
