import { describe, expect, it } from "vitest";
import { analysisToJson, analysisToMarkdown, formatSource } from "./markdown";
import { sampleAnalysis } from "./__fixtures__/analysis";

describe("analysisToMarkdown", () => {
  const md = analysisToMarkdown(sampleAnalysis);

  it("includes the instruction, run metadata and summary", () => {
    expect(md).toContain("# DocBench analysis");
    expect(md).toContain(`**Instruction:** ${sampleAnalysis.instruction}`);
    expect(md).toContain("Citations verified: 3 of 4");
    expect(md).toContain("## Summary");
    expect(md).toContain("_AI interpretation._");
    expect(md).toContain(sampleAnalysis.summary);
    expect(md).toContain("## Warnings");
  });

  it("groups findings by category with kind and sources", () => {
    const discrepancies = md.indexOf("## Discrepancies");
    const high = md.indexOf("Licence number mismatch");
    const missing = md.indexOf("## Missing information");
    const low = md.indexOf("GST certificate not received");
    expect(discrepancies).toBeGreaterThan(-1);
    expect(high).toBeGreaterThan(discrepancies);
    expect(missing).toBeGreaterThan(high);
    expect(low).toBeGreaterThan(missing);
    expect(md).not.toContain("## Risks");
    expect(md).not.toContain("## Insights");
    expect(md).toContain("1. **Licence number mismatch** — High severity · Interpretation · confidence 95%");
    expect(md).toContain('Source: 01-loan-application-form.pdf · p.1 · "Trade licence no: TL-2024-55812"');
    expect(md).toContain('02-trade-licence.txt · line 3 · "Licence number : TL-2024-55821" _(unverified)_');
  });

  it("renders the comparison as a markdown table with escaped pipes", () => {
    expect(md).toContain("| Field | Status | 01-loan-application-form.pdf | 02-trade-licence.txt |");
    expect(md).toContain("| --- | --- | --- | --- |");
    expect(md).toContain("| Licence number | Mismatch | TL-2024-55812 (p.1) | TL-2024-55821 |");
    expect(md).toContain("| GST number | Single source | 27AAB\\|1234 | — |");
    expect(md).toContain("- Licence number: Transposed digits");
  });

  it("includes missing items and per-document key values", () => {
    expect(md).toContain("- **Applicant signature** (expected in Loan application form): Signature box is blank.");
    expect(md).toContain("### 02-trade-licence.txt");
    expect(md).toContain("_Only the most relevant parts of this document were analysed._");
    expect(md).toContain('| Licence number | TL-2024-55821 | line 3 | "Licence number : TL-2024-55821" |');
  });

  it("puts risks and insights under their own headings and leaves matches out", () => {
    const base = sampleAnalysis.findings[0]!;
    const out = analysisToMarkdown({
      ...sampleAnalysis,
      missing: [],
      findings: [
        { ...base, id: "r", category: "risk", title: "Licence expires before loan tenure" },
        { ...base, id: "i", category: "insight", title: "Revenue grew 12% year on year" },
        { ...base, id: "m", category: "match", title: "Names agree" },
      ],
    });
    expect(out).not.toContain("## Discrepancies");
    expect(out).not.toContain("## Missing information");
    expect(out.indexOf("## Risks")).toBeLessThan(out.indexOf("Licence expires before loan tenure"));
    expect(out.indexOf("## Insights")).toBeGreaterThan(out.indexOf("## Risks"));
    expect(out.indexOf("Revenue grew 12% year on year")).toBeGreaterThan(out.indexOf("## Insights"));
    expect(out).not.toContain("Names agree");
  });

  it("is deterministic and handles empty sections", () => {
    expect(analysisToMarkdown(sampleAnalysis)).toBe(md);
    const empty = analysisToMarkdown({ ...sampleAnalysis, findings: [], comparison: [], missing: [], perDocument: [], warnings: [] });
    expect(empty).toContain("_No discrepancies found._");
    expect(empty).toContain("_No comparable fields._");
    expect(empty).not.toContain("## Missing information");
    expect(empty).not.toContain("## Warnings");
  });
});

describe("formatSource / analysisToJson", () => {
  it("flattens whitespace in quotes", () => {
    expect(
      formatSource({ documentId: "x", documentName: "a.csv", locator: "row 4", quote: "a\n  b", verified: true }),
    ).toBe('a.csv · row 4 · "a b"');
  });
  it("round-trips JSON", () => {
    expect(JSON.parse(analysisToJson(sampleAnalysis))).toEqual(sampleAnalysis);
  });
});
