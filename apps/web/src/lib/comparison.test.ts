import { describe, expect, it } from "vitest";
import type { ComparisonRow } from "@docbench/shared";
import { dedupeComparison, formatCellValue } from "./comparison";

const row = (label: string, status: ComparisonRow["status"], cells: [string, string | null][], note: string | null = null): ComparisonRow => ({
  field: label.toLowerCase().replace(/\s+/g, "_"),
  label,
  status,
  note,
  cells: cells.map(([documentId, value]) => ({ documentId, value, source: null })),
});

describe("dedupeComparison", () => {
  it("merges rows whose labels normalise to the same key", () => {
    const merged = dedupeComparison([
      row("Annual revenue", "match", [["a", "INR 2,40,00,000"], ["b", null]]),
      row("Annual Revenue:", "mismatch", [["b", "19200000"]], "FY2025-26"),
      row("Net profit", "match", [["a", "1"]]),
    ]);
    expect(merged).toHaveLength(2);
    expect(merged[0]!.status).toBe("mismatch");
    expect(merged[0]!.note).toBe("FY2025-26");
    expect(merged[0]!.cells.map((c) => c.value)).toEqual(["INR 2,40,00,000", "19200000"]);
  });
});

describe("formatCellValue", () => {
  it("groups bare numbers in rupee rows the Indian way", () => {
    expect(formatCellValue("19200000", ["INR 2,40,00,000", "19200000"])).toBe("INR 1,92,00,000");
  });
  it("leaves other values alone", () => {
    expect(formatCellValue("19200000", ["19200000", "17500000"])).toBe("19200000");
    expect(formatCellValue("42", ["INR 5", "42"])).toBe("42");
    expect(formatCellValue("TL-2024-55812", ["INR 5"])).toBe("TL-2024-55812");
  });
});
