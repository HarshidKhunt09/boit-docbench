import { describe, expect, it } from "vitest";
import { withPeriod } from "../src/analysis/periods.js";
import { crossCheck, pickFact } from "../src/analysis/providers/mock/crossCheck.js";
import { normalisePeriod } from "../src/analysis/providers/mock/fields.js";
import type { CrossDocumentInput, RawFact } from "../src/analysis/providers/types.js";
import { CitationVerifier } from "../src/analysis/verifyCitations.js";

const fact = (field: string, label: string, value: string, quote: string, locator: string, period?: string | null): RawFact => ({
  field, label, value, quote, locator, ...(period !== undefined ? { period } : {}),
});

const form = {
  id: "form", name: "form.pdf", format: "pdf" as const, summary: "",
  facts: [
    fact("document_type", "Document type", "Loan application form", "Business Loan Application", "p.1"),
    fact("net_profit", "Net profit (FY2025-26)", "INR 31,50,000", "Net profit (FY2025-26): INR 31,50,000", "p.1"),
    fact("existing_loans", "Existing loans outstanding", "None", "Existing loans outstanding: None", "p.2"),
  ],
};

const csv = (facts: RawFact[]) => ({ id: "csv", name: "fin.csv", format: "csv" as const, summary: "", facts: [
  fact("document_type", "Document type", "Financial statements", "company,fiscal_year,metric,value_inr", "row 1"),
  ...facts,
] });

describe("fiscal periods", () => {
  it("normalises the usual ways of writing an Indian fiscal year", () => {
    for (const s of ["FY2025-26", "FY 2025-26", "fy2025/26", "2025-2026", "FY26", "FY2026", "FY2025–26"]) {
      expect(normalisePeriod(s), s).toBe("FY2025-26");
    }
    expect(normalisePeriod("2025-2027")).toBeNull();
    expect(normalisePeriod("audited")).toBeNull();
    expect(normalisePeriod(null)).toBeNull();
  });

  it("never falls back to document order when periods are unknown", () => {
    const a = fact("total_debt", "Total debt", "1200000", "1200000", "row 2");
    const b = fact("total_debt", "Total debt", "1850000", "1850000", "row 3");
    expect(pickFact([a, b], null, true)).toBeUndefined();
    expect(pickFact([a], null, true)).toBe(a);
    const old = { ...a, period: "FY2024-25" };
    const latest = { ...b, period: "FY2025-26" };
    expect(pickFact([latest, old], null, true)).toBe(latest);
    expect(pickFact([old, latest], null, true)).toBe(latest);
    expect(pickFact([old, latest], "FY2023-24", true)).toBeUndefined();
  });

  it("does not report a FY2025-26 discrepancy against FY2024-25 figures; says they are not comparable", () => {
    const input: CrossDocumentInput = {
      instruction: "Identify inconsistencies",
      documents: [form, csv([fact("net_profit", "Net profit", "2100000", "FY2024-25,net_profit,2100000", "row 3", "FY2024-25")])],
    };
    const out = crossCheck(input);
    expect(out.findings.filter((f) => f.category === "discrepancy")).toEqual([]);
    expect(out.findings.some((f) => /for FY2025-26/.test(f.detail) && f.severity === "high")).toBe(false);
    const insight = out.findings.find((f) => /net profit/i.test(f.title))!;
    expect(insight).toMatchObject({ category: "insight", severity: "low", topic: "net_profit" });
    expect(insight.title).toBe("Net profit: no figure for FY2025-26 to compare");
    expect(insight.detail).toContain("FY2024-25");
    const row = out.comparison.find((r) => r.field === "net_profit")!;
    expect(row.note ?? "").not.toMatch(/Compared for/);
    expect(row.cells.find((c) => c.documentId === "csv")!.value).toBeNull();
  });

  it("compares only the same period when both are present, whatever the row order", () => {
    const input: CrossDocumentInput = {
      instruction: "Identify inconsistencies",
      documents: [form, csv([
        fact("net_profit", "Net profit", "2450000", "FY2025-26,net_profit,2450000", "row 6", "FY2025-26"),
        fact("net_profit", "Net profit", "2100000", "FY2024-25,net_profit,2100000", "row 3", "FY2024-25"),
      ])],
    };
    const f = crossCheck(input).findings.find((x) => x.category === "discrepancy")!;
    expect(f.detail).toContain("24,50,000");
    expect(f.detail).not.toContain("21,00,000");
    expect(f.detail).toContain("for FY2025-26");
  });

  it("cites the latest period's debt against an 'Existing loans: None' declaration, and skips undated duplicates", () => {
    const dated: CrossDocumentInput = {
      instruction: "Identify inconsistencies",
      documents: [form, csv([
        fact("total_debt", "Total debt", "1200000", "FY2024-25,total_debt,1200000", "row 4", "FY2024-25"),
        fact("total_debt", "Total debt", "1850000", "FY2025-26,total_debt,1850000", "row 7", "FY2025-26"),
      ])],
    };
    const risk = crossCheck(dated).findings.find((f) => f.topic === "existing_loans")!;
    expect(risk.detail).toContain("18,50,000");
    expect(risk.detail).toContain("FY2025-26");
    expect(risk.detail).not.toContain("12,00,000");

    const undated: CrossDocumentInput = {
      instruction: "Identify inconsistencies",
      documents: [form, csv([
        fact("total_debt", "Total debt", "1200000", "1200000", "row 4", null),
        fact("total_debt", "Total debt", "1850000", "1850000", "row 7", null),
      ])],
    };
    expect(crossCheck(undated).findings.some((f) => f.topic === "existing_loans")).toBe(false);
  });

  it("derives a CSV fact's period from the fiscal_year column of the row its quote verifies to", () => {
    const segments = [
      { seq: 0, locator: "row 1", text: "company,fiscal_year,metric,value_inr" },
      { seq: 1, locator: "row 2", text: "Acme,FY2024-25,net_profit,2100000" },
      { seq: 2, locator: "row 3", text: "Acme,2025-26,net_profit,2450000" },
    ];
    const verifier = new CitationVerifier([{ id: "csv", name: "fin.csv", segments }]);
    const ctx = { verifier, documentId: "csv", segments };
    expect(withPeriod(fact("net_profit", "Net profit", "2450000", "2450000", "row 2"), ctx)).toMatchObject({
      period: "FY2025-26",
      label: "Net profit FY2025-26",
    });
    expect(withPeriod(fact("net_profit", "Net profit", "999", "999", "row 2"), ctx).period).toBeNull();
    expect(withPeriod(fact("net_profit", "Net profit", "1", "1", "row 2", "FY 2024/25"), ctx).period).toBe("FY2024-25");
    expect(withPeriod(fact("annual_revenue", "Annual revenue (FY2025-26)", "x", "x", "p.1"), null).period).toBe("FY2025-26");
  });
});
