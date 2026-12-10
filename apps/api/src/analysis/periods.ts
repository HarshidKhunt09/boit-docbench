import Papa from "papaparse";
import type { DocumentSegment } from "@docbench/shared";
import { fiscalYearOf, normalisePeriod, periodOf } from "./providers/mock/fields.js";
import type { RawFact } from "./providers/types.js";
import type { CitationVerifier } from "./verifyCitations.js";

export interface CsvContext {
  verifier: CitationVerifier;
  documentId: string;
  segments: DocumentSegment[];
}

const parseRow = (text: string): string[] => Papa.parse<string[]>(text).data[0] ?? [];

/**
 * Fiscal year of the CSV row a fact was taken from: the row's year/period column when the header
 * has one, else a fiscal year written anywhere in the row. The row is the one the fact's quote
 * actually verifies to, not the locator the model claimed.
 */
export function csvRowPeriod(fact: RawFact, ctx: CsvContext): string | null {
  const located = ctx.verifier.verify({ documentId: ctx.documentId, locator: fact.locator, quote: fact.quote });
  if (!located.verified) return null;
  const row = ctx.segments.find((s) => s.locator === located.locator);
  if (!row || row.locator === "row 1") return null;
  const header = ctx.segments.find((s) => s.locator === "row 1");
  if (header) {
    const col = parseRow(header.text).findIndex((h) => /year|period|\bfy\b/i.test(h.trim()));
    const period = col >= 0 ? normalisePeriod(parseRow(row.text)[col]) : null;
    if (period) return period;
  }
  return fiscalYearOf(row.text);
}

/**
 * Give a fact a canonical structured period ("FY2025-26"). The model's period wins when readable;
 * CSV facts otherwise take their row's fiscal year (and show it in the label, which the model
 * often omits); other facts take a fiscal year written in their label or quote.
 */
export function withPeriod(fact: RawFact, csv: CsvContext | null): RawFact {
  const period = normalisePeriod(fact.period) ?? (csv ? csvRowPeriod(fact, csv) : periodOf(fact));
  if (!period) return { ...fact, period: null };
  const label = csv && !fiscalYearOf(fact.label) ? `${fact.label} ${period}` : fact.label;
  return { ...fact, period, label };
}
