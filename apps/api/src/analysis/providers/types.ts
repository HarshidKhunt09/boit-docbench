import { z } from "zod";
import {
  ComparisonStatusSchema,
  FindingCategorySchema,
  FindingKindSchema,
  SeveritySchema,
  type DocumentFormat,
  type ProviderName,
} from "@docbench/shared";

/* Raw provider output. The pipeline adds ids, document names and verification afterwards.
   Over-long strings and lists are cut to size instead of rejected: a valid but verbose answer
   must not fail the whole analysis. */

const text = (max: number) => z.string().transform((s) => (s.length > max ? s.slice(0, max) : s));
const list = <T extends z.ZodType>(item: T, max: number) => z.array(item).transform((a) => a.slice(0, max));
const unit = z.number().transform((n) => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0));

export const RawFactSchema = z.object({
  field: z.string().min(1).transform((s) => s.slice(0, 80)),
  label: text(200),
  value: text(2000),
  quote: text(2000),
  locator: text(100),
  /** Fiscal period the value refers to (e.g. "FY2025-26"); null/absent when not period-based. */
  period: text(40).nullish(),
});
export type RawFact = z.infer<typeof RawFactSchema>;

export const PerDocumentOutputSchema = z.object({
  summary: text(4000),
  facts: list(RawFactSchema, 200),
});
export type PerDocumentOutput = z.infer<typeof PerDocumentOutputSchema>;

export const RawSourceSchema = z.object({
  documentId: z.string(),
  locator: text(100),
  quote: text(2000),
});
export type RawSource = z.infer<typeof RawSourceSchema>;

export const RawFindingSchema = z.object({
  category: FindingCategorySchema,
  severity: SeveritySchema,
  kind: FindingKindSchema,
  title: z.string().min(1).transform((s) => s.slice(0, 300)),
  detail: text(4000),
  confidence: unit,
  sources: list(RawSourceSchema, 20),
  /**
   * Internal, set by the rule engine only: what the finding is about (a canonical field such as
   * "net_profit", or "missing:<item>"). Used to merge rule and model findings; never sent to a model.
   */
  topic: z.string().max(80).optional(),
});
export type RawFinding = z.infer<typeof RawFindingSchema>;

export const RawComparisonRowSchema = z.object({
  field: text(80),
  label: text(200),
  status: ComparisonStatusSchema,
  cells: list(
    z.object({
      documentId: z.string(),
      value: text(2000).nullable(),
      quote: text(2000).nullable(),
      locator: text(100).nullable(),
    }),
    50,
  ),
  note: text(1000).nullable(),
});
export type RawComparisonRow = z.infer<typeof RawComparisonRowSchema>;

export const RawMissingSchema = z.object({
  item: z.string().min(1).transform((s) => s.slice(0, 300)),
  reason: text(2000),
  expectedIn: text(300).nullable(),
  sources: list(RawSourceSchema, 20),
});
export type RawMissing = z.infer<typeof RawMissingSchema>;

export const CrossDocumentOutputSchema = z.object({
  summary: text(6000),
  findings: list(RawFindingSchema, 100),
  comparison: list(RawComparisonRowSchema, 100),
  missing: list(RawMissingSchema, 50),
});
export type CrossDocumentOutput = z.infer<typeof CrossDocumentOutputSchema>;

/* ------------------------------ inputs ----------------------------- */

export interface DocumentRef {
  id: string;
  name: string;
  format: DocumentFormat;
}

/** A selected chunk of a document, with its locator range (e.g. "lines 1–40", "p.2"). */
export interface ContextSection {
  locator: string;
  text: string;
}

export interface PerDocumentInput {
  instruction: string;
  document: DocumentRef;
  sections: ContextSection[];
  truncated: boolean;
}

export interface CrossDocumentInput {
  instruction: string;
  /** Facts per document, tagged with the document id. No raw text. */
  documents: Array<DocumentRef & { summary: string; facts: RawFact[] }>;
}

export interface CallOptions {
  /** Aborted when the analysis deadline passes; providers should stop work and reject. */
  signal?: AbortSignal;
}

export interface LlmProvider {
  readonly name: ProviderName;
  readonly model: string;
  analyseDocument(input: PerDocumentInput, options?: CallOptions): Promise<PerDocumentOutput>;
  analyseAcrossDocuments(input: CrossDocumentInput, options?: CallOptions): Promise<CrossDocumentOutput>;
}
