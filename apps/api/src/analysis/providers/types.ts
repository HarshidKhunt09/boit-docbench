import { z } from "zod";
import {
  ComparisonStatusSchema,
  FindingCategorySchema,
  FindingKindSchema,
  SeveritySchema,
  type DocumentFormat,
  type ProviderName,
} from "@docbench/shared";

/* Raw provider output. The pipeline adds ids, document names and verification afterwards. */

export const RawFactSchema = z.object({
  field: z.string().min(1).max(80),
  label: z.string().max(200),
  value: z.string().max(2000),
  quote: z.string().max(2000),
  locator: z.string().max(100),
  /** Fiscal period the value refers to (e.g. "FY2025-26"); null/absent when not period-based. */
  period: z.string().max(40).nullish(),
});
export type RawFact = z.infer<typeof RawFactSchema>;

export const PerDocumentOutputSchema = z.object({
  summary: z.string().max(4000),
  facts: z.array(RawFactSchema).max(200),
});
export type PerDocumentOutput = z.infer<typeof PerDocumentOutputSchema>;

export const RawSourceSchema = z.object({
  documentId: z.string(),
  locator: z.string().max(100),
  quote: z.string().max(2000),
});
export type RawSource = z.infer<typeof RawSourceSchema>;

export const RawFindingSchema = z.object({
  category: FindingCategorySchema,
  severity: SeveritySchema,
  kind: FindingKindSchema,
  title: z.string().min(1).max(300),
  detail: z.string().max(4000),
  confidence: z.number().min(0).max(1),
  sources: z.array(RawSourceSchema).max(20),
  /**
   * Internal, set by the rule engine only: what the finding is about (a canonical field such as
   * "net_profit", or "missing:<item>"). Used to merge rule and model findings; never sent to a model.
   */
  topic: z.string().max(80).optional(),
});
export type RawFinding = z.infer<typeof RawFindingSchema>;

export const RawComparisonRowSchema = z.object({
  field: z.string(),
  label: z.string(),
  status: ComparisonStatusSchema,
  cells: z.array(
    z.object({
      documentId: z.string(),
      value: z.string().nullable(),
      quote: z.string().nullable(),
      locator: z.string().nullable(),
    }),
  ),
  note: z.string().nullable(),
});
export type RawComparisonRow = z.infer<typeof RawComparisonRowSchema>;

export const RawMissingSchema = z.object({
  item: z.string().min(1),
  reason: z.string(),
  expectedIn: z.string().nullable(),
  sources: z.array(RawSourceSchema).max(20),
});
export type RawMissing = z.infer<typeof RawMissingSchema>;

export const CrossDocumentOutputSchema = z.object({
  summary: z.string().max(6000),
  findings: z.array(RawFindingSchema).max(100),
  comparison: z.array(RawComparisonRowSchema).max(100),
  missing: z.array(RawMissingSchema).max(50),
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

export interface LlmProvider {
  readonly name: ProviderName;
  readonly model: string;
  analyseDocument(input: PerDocumentInput): Promise<PerDocumentOutput>;
  analyseAcrossDocuments(input: CrossDocumentInput): Promise<CrossDocumentOutput>;
}
