import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { AnalysisResultSchema, type AnalysisResult } from "@docbench/shared";
import { MockProvider } from "../src/analysis/providers/mock.js";
import type { LlmProvider, PerDocumentInput } from "../src/analysis/providers/types.js";
import { buildTestApp, offlineOcr, samplePath, type TestApp } from "./helpers.js";

/**
 * Behaves like a terse LLM: CSV facts carry no fiscal year (label or period) and quote only the
 * number, and the cross-document pass returns nothing, so the rule checks must do the work.
 */
class TerseLlm implements LlmProvider {
  readonly name = "openai" as const;
  readonly model = "fake-llm";
  private readonly mock = new MockProvider();

  async analyseDocument(input: PerDocumentInput) {
    const out = await this.mock.analyseDocument(input);
    if (input.document.format !== "csv") return out;
    return {
      ...out,
      facts: out.facts.map((f) =>
        f.field === "document_type" || f.field === "company_name"
          ? f
          : { ...f, label: f.label.replace(/\s*FY\S+/, ""), period: null, quote: f.value, locator: "row 2" },
      ),
    };
  }

  async analyseAcrossDocuments() {
    return { summary: "Model summary.", findings: [], comparison: [], missing: [] };
  }
}

describe("fiscal year matching for CSV metrics (LLM path with rule checks)", () => {
  let t: TestApp;
  let result: AnalysisResult;

  beforeAll(async () => {
    t = buildTestApp({ provider: new TerseLlm(), ocr: offlineOcr });
    const up = await request(t.app)
      .post("/api/documents")
      .attach("files", samplePath("valid/01-loan-application-form.pdf"))
      .attach("files", samplePath("valid/03-financial-statements.csv"));
    const ids = (up.body.accepted as Array<{ id: string }>).map((d) => d.id);
    const res = await request(t.app)
      .post("/api/analyses")
      .send({ instruction: "Identify inconsistencies between the application form and supporting documents", documentIds: ids });
    expect(res.status).toBe(201);
    result = AnalysisResultSchema.parse(res.body);
  });

  afterAll(async () => {
    await t.close();
  });

  it("labels CSV facts with the fiscal year of their row", () => {
    const csv = result.perDocument.find((p) => p.documentName === "03-financial-statements.csv")!;
    const profit = csv.facts.filter((f) => f.field === "net_profit").map((f) => f.label);
    expect(profit).toEqual(["Net profit FY2024-25", "Net profit FY2025-26"]);
  });

  it("compares declared FY2025-26 net profit with the FY2025-26 audited row (row 6, 2450000)", () => {
    const f = result.findings.find((x) => /net profit/i.test(x.title))!;
    expect(f).toBeDefined();
    const csvSource = f.sources.find((s) => s.documentName === "03-financial-statements.csv")!;
    expect(csvSource).toMatchObject({ quote: "2450000", locator: "row 6", verified: true });
    expect(f.detail).toContain("24,50,000");
    expect(f.detail).not.toContain("21,00,000");
  });

  it("uses the matching year for revenue, debt and employees too", () => {
    const quoteOf = (re: RegExp): string | undefined =>
      result.findings.find((x) => re.test(x.title))?.sources.find((s) => s.documentName.endsWith(".csv"))?.quote;
    expect(quoteOf(/revenue/i)).toBe("19200000");
    expect(quoteOf(/existing loans/i)).toBe("1850000");
    expect(quoteOf(/employee/i)).toBe("38");
  });

  it("does not add provenance text to user-facing details", () => {
    for (const f of result.findings) expect(f.detail).not.toMatch(/rule check/i);
  });
});
