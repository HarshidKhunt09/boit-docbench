import { describe, expect, it } from "vitest";
import { withRuleChecks } from "../src/analysis/ruleChecks.js";
import type { CrossDocumentInput } from "../src/analysis/providers/types.js";

const input: CrossDocumentInput = {
  instruction: "Identify inconsistencies",
  documents: [
    {
      id: "form", name: "form.pdf", format: "pdf", summary: "",
      facts: [
        { field: "document_type", label: "Document type", value: "Loan application form", quote: "Business Loan Application", locator: "p.1" },
        { field: "licence_number", label: "Trade licence no", value: "TL-1", quote: "Trade licence no: TL-1", locator: "p.1" },
        { field: "employees", label: "Number of employees", value: "42", quote: "Number of employees: 42", locator: "p.1" },
      ],
    },
    {
      id: "lic", name: "licence.txt", format: "txt", summary: "",
      facts: [
        { field: "document_type", label: "Document type", value: "Trade licence", quote: "TRADE LICENCE", locator: "line 1" },
        { field: "licence_number", label: "Licence number", value: "TL-2", quote: "Licence number : TL-2", locator: "line 3" },
        { field: "employees", label: "Employees", value: "38", quote: "Employees: 38", locator: "line 4" },
      ],
    },
  ],
};

describe("withRuleChecks", () => {
  it("adds rule findings the model missed and skips the ones it already cited", () => {
    const merged = withRuleChecks(input, {
      summary: "LLM summary.",
      findings: [
        {
          category: "discrepancy", severity: "high", kind: "extracted_fact", title: "Licence mismatch", detail: "", confidence: 0.9,
          sources: [
            { documentId: "form", locator: "p.1", quote: "Trade licence no: TL-1" },
            { documentId: "lic", locator: "line 3", quote: "licence number : TL-2" },
          ],
        },
      ],
      comparison: [],
      missing: [],
    });
    const titles = merged.findings.map((f) => f.title);
    expect(titles.filter((t) => /licence/i.test(t))).toEqual(["Licence mismatch"]);
    expect(titles).toContain("Employee count differs between documents");
    expect(merged.summary).toMatch(/Rule checks added/);
    expect(merged.comparison.map((r) => r.field)).toEqual(expect.arrayContaining(["licence_number", "employees"]));
  });
});
