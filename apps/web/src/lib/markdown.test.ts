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

  it("lists discrepancies by severity with kind and sources", () => {
    const high = md.indexOf("Licence number mismatch");
    const low = md.indexOf("GST certificate not received");
    expect(high).toBeGreaterThan(-1);
    expect(low).toBeGreaterThan(high);
    expect(md).toContain("High severity · Discrepancy · Interpretation · confidence 95%");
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

  it("is deterministic and handles empty sections", () => {
    expect(analysisToMarkdown(sampleAnalysis)).toBe(md);
    const empty = analysisToMarkdown({ ...sampleAnalysis, findings: [], comparison: [], missing: [], perDocument: [], warnings: [] });
    expect(empty).toContain("_No discrepancies found._");
    expect(empty).toContain("_No comparable fields._");
    expect(empty).toContain("_Nothing reported missing._");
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
