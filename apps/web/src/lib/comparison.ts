import type { ComparisonRow, ComparisonStatus } from "@docbench/shared";

const STATUS_RANK: Record<ComparisonStatus, number> = { mismatch: 0, partial: 1, match: 2, single_source: 3 };

/** "Annual revenue", "annual_revenue" and "Annual Revenue:" share one key. */
export function labelKey(label: string): string {
  return label.toLowerCase().replace(/[^a-z0-9]/g, "");
}

/**
 * Merge rows that describe the same field under slightly different labels.
 * The first row wins; empty cells are filled from later duplicates, notes are kept
 * once, and the most serious status is kept.
 */
export function dedupeComparison(rows: readonly ComparisonRow[]): ComparisonRow[] {
  const out = new Map<string, ComparisonRow>();
  for (const row of rows) {
    const key = labelKey(row.label) || row.field;
    const prev = out.get(key);
    if (!prev) {
      out.set(key, { ...row, cells: [...row.cells] });
      continue;
    }
    for (const cell of row.cells) {
      const i = prev.cells.findIndex((c) => c.documentId === cell.documentId);
      if (i === -1) prev.cells.push(cell);
      else if (prev.cells[i]!.value === null && cell.value !== null) prev.cells[i] = cell;
    }
    if (STATUS_RANK[row.status] < STATUS_RANK[prev.status]) prev.status = row.status;
    if (!prev.note && row.note) prev.note = row.note;
  }
  return [...out.values()];
}

const inr = new Intl.NumberFormat("en-IN");
const isCurrency = (v: string) => /\bINR\b|₹|\bRs\.?\s/i.test(v);

/**
 * Present a cell value. A bare number (e.g. "19200000" from a CSV) is shown as
 * "INR 1,92,00,000" when another value in the same row is written in rupees.
 */
export function formatCellValue(value: string, rowValues: readonly (string | null)[]): string {
  const bare = value.trim();
  if (!/^\d{4,}(\.\d+)?$/.test(bare)) return value;
  if (!rowValues.some((v) => v !== null && v !== value && isCurrency(v))) return value;
  return `INR ${inr.format(Number(bare))}`;
}
