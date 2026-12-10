import { z } from "zod";

/* ------------------------------------------------------------------ */
/* Limits shared by client-side and server-side validation             */
/* ------------------------------------------------------------------ */

export const LIMITS = {
  instructionMin: 5,
  instructionMax: 2000,
  maxDocumentsPerAnalysis: 10,
} as const;

/* ------------------------------------------------------------------ */
/* Documents                                                           */
/* ------------------------------------------------------------------ */

export const DOCUMENT_FORMATS = ["pdf", "txt", "md", "csv", "png", "jpg"] as const;
export const DocumentFormatSchema = z.enum(DOCUMENT_FORMATS);
export type DocumentFormat = z.infer<typeof DocumentFormatSchema>;

/** File extensions accepted by the upload endpoint, mapped to a format. */
export const EXTENSION_TO_FORMAT: Readonly<Record<string, DocumentFormat>> = {
  ".pdf": "pdf",
  ".txt": "txt",
  ".md": "md",
  ".markdown": "md",
  ".csv": "csv",
  ".png": "png",
  ".jpg": "jpg",
  ".jpeg": "jpg",
};

export const DocumentSummarySchema = z.object({
  id: z.string(),
  originalName: z.string(),
  format: DocumentFormatSchema,
  mimeType: z.string(),
  sizeBytes: z.number().int().nonnegative(),
  pageCount: z.number().int().nonnegative(),
  charCount: z.number().int().nonnegative(),
  chunkCount: z.number().int().nonnegative(),
  warnings: z.array(z.string()),
  createdAt: z.string(),
});
export type DocumentSummary = z.infer<typeof DocumentSummarySchema>;

/** A located piece of a document: a PDF page, a block of text lines, a CSV row, OCR text. */
export const DocumentSegmentSchema = z.object({
  seq: z.number().int().nonnegative(),
  locator: z.string(),
  text: z.string(),
});
export type DocumentSegment = z.infer<typeof DocumentSegmentSchema>;

export const DocumentDetailSchema = DocumentSummarySchema.extend({
  segments: z.array(DocumentSegmentSchema),
});
export type DocumentDetail = z.infer<typeof DocumentDetailSchema>;

export const REJECTION_CODES = [
  "EMPTY_FILE",
  "FILE_TOO_LARGE",
  "TOO_MANY_FILES",
  "UNSUPPORTED_TYPE",
  "TYPE_MISMATCH",
  "UNREADABLE",
  "NO_TEXT",
] as const;
export const RejectionCodeSchema = z.enum(REJECTION_CODES);
export type RejectionCode = z.infer<typeof RejectionCodeSchema>;

export const RejectedFileSchema = z.object({
  fileName: z.string(),
  code: RejectionCodeSchema,
  message: z.string(),
});
export type RejectedFile = z.infer<typeof RejectedFileSchema>;

export const UploadResponseSchema = z.object({
  accepted: z.array(DocumentSummarySchema),
  rejected: z.array(RejectedFileSchema),
});
export type UploadResponse = z.infer<typeof UploadResponseSchema>;

/* ------------------------------------------------------------------ */
/* Analysis                                                            */
/* ------------------------------------------------------------------ */

export const CreateAnalysisRequestSchema = z.object({
  instruction: z
    .string()
    .trim()
    .min(LIMITS.instructionMin, `Instruction must be at least ${LIMITS.instructionMin} characters`)
    .max(LIMITS.instructionMax, `Instruction must be at most ${LIMITS.instructionMax} characters`),
  documentIds: z
    .array(z.string().min(1))
    .min(1, "Select at least one document")
    .max(LIMITS.maxDocumentsPerAnalysis, `Select at most ${LIMITS.maxDocumentsPerAnalysis} documents`)
    .refine((ids) => new Set(ids).size === ids.length, "Duplicate document ids"),
});
export type CreateAnalysisRequest = z.infer<typeof CreateAnalysisRequestSchema>;

/** Where a finding comes from. `verified` = the quote was found verbatim in the stored document text. */
export const SourceRefSchema = z.object({
  documentId: z.string(),
  documentName: z.string(),
  locator: z.string(),
  quote: z.string(),
  verified: z.boolean(),
});
export type SourceRef = z.infer<typeof SourceRefSchema>;

/** A key-value fact extracted from a single document during the per-document pass. */
export const ExtractedFactSchema = z.object({
  field: z.string(),
  label: z.string(),
  value: z.string(),
  source: SourceRefSchema,
});
export type ExtractedFact = z.infer<typeof ExtractedFactSchema>;

export const PerDocumentResultSchema = z.object({
  documentId: z.string(),
  documentName: z.string(),
  summary: z.string(),
  facts: z.array(ExtractedFactSchema),
  truncated: z.boolean(),
});
export type PerDocumentResult = z.infer<typeof PerDocumentResultSchema>;

export const FINDING_CATEGORIES = ["discrepancy", "missing", "risk", "insight", "match"] as const;
export const FindingCategorySchema = z.enum(FINDING_CATEGORIES);
export type FindingCategory = z.infer<typeof FindingCategorySchema>;

export const SEVERITIES = ["high", "medium", "low", "info"] as const;
export const SeveritySchema = z.enum(SEVERITIES);
export type Severity = z.infer<typeof SeveritySchema>;

/**
 * extracted_fact     = directly stated in the cited document(s), verifiable by quote.
 * ai_interpretation  = a conclusion the model reasoned from facts (comparison, inference, judgement).
 */
export const FINDING_KINDS = ["extracted_fact", "ai_interpretation"] as const;
export const FindingKindSchema = z.enum(FINDING_KINDS);
export type FindingKind = z.infer<typeof FindingKindSchema>;

export const FindingSchema = z.object({
  id: z.string(),
  category: FindingCategorySchema,
  severity: SeveritySchema,
  kind: FindingKindSchema,
  title: z.string(),
  detail: z.string(),
  confidence: z.number().min(0).max(1),
  sources: z.array(SourceRefSchema),
});
export type Finding = z.infer<typeof FindingSchema>;

export const COMPARISON_STATUSES = ["match", "mismatch", "partial", "single_source"] as const;
export const ComparisonStatusSchema = z.enum(COMPARISON_STATUSES);
export type ComparisonStatus = z.infer<typeof ComparisonStatusSchema>;

export const ComparisonCellSchema = z.object({
  documentId: z.string(),
  value: z.string().nullable(),
  source: SourceRefSchema.nullable(),
});
export type ComparisonCell = z.infer<typeof ComparisonCellSchema>;

export const ComparisonRowSchema = z.object({
  field: z.string(),
  label: z.string(),
  status: ComparisonStatusSchema,
  cells: z.array(ComparisonCellSchema),
  note: z.string().nullable(),
});
export type ComparisonRow = z.infer<typeof ComparisonRowSchema>;

export const MissingItemSchema = z.object({
  item: z.string(),
  reason: z.string(),
  expectedIn: z.string().nullable(),
  sources: z.array(SourceRefSchema),
});
export type MissingItem = z.infer<typeof MissingItemSchema>;

export const ProviderNameSchema = z.enum(["openai", "mock"]);
export type ProviderName = z.infer<typeof ProviderNameSchema>;

export const AnalysisResultSchema = z.object({
  id: z.string(),
  instruction: z.string(),
  createdAt: z.string(),
  provider: ProviderNameSchema,
  model: z.string(),
  documents: z.array(
    z.object({ id: z.string(), name: z.string(), format: DocumentFormatSchema }),
  ),
  /** AI-written consolidated summary. Always an interpretation. */
  summary: z.string(),
  perDocument: z.array(PerDocumentResultSchema),
  findings: z.array(FindingSchema),
  comparison: z.array(ComparisonRowSchema),
  missing: z.array(MissingItemSchema),
  warnings: z.array(z.string()),
  stats: z.object({
    durationMs: z.number().int().nonnegative(),
    documentsAnalysed: z.number().int().nonnegative(),
    chunksUsed: z.number().int().nonnegative(),
    chunksTotal: z.number().int().nonnegative(),
    citationsVerified: z.number().int().nonnegative(),
    citationsTotal: z.number().int().nonnegative(),
  }),
});
export type AnalysisResult = z.infer<typeof AnalysisResultSchema>;

export const AnalysisListItemSchema = z.object({
  id: z.string(),
  instruction: z.string(),
  createdAt: z.string(),
  provider: ProviderNameSchema,
  documentCount: z.number().int().nonnegative(),
  findingCount: z.number().int().nonnegative(),
});
export type AnalysisListItem = z.infer<typeof AnalysisListItemSchema>;

/* ------------------------------------------------------------------ */
/* Misc                                                                */
/* ------------------------------------------------------------------ */

export const HealthResponseSchema = z.object({
  ok: z.boolean(),
  provider: ProviderNameSchema,
  model: z.string(),
  limits: z.object({
    maxFileMb: z.number(),
    maxFiles: z.number(),
    acceptedExtensions: z.array(z.string()),
  }),
});
export type HealthResponse = z.infer<typeof HealthResponseSchema>;

export const ERROR_CODES = [
  "VALIDATION_ERROR",
  "NOT_FOUND",
  "NO_FILES",
  "TOO_MANY_FILES",
  "RATE_LIMITED",
  "AI_PROVIDER_ERROR",
  "AI_INVALID_OUTPUT",
  "PAYLOAD_TOO_LARGE",
  "INTERNAL_ERROR",
] as const;
export const ErrorCodeSchema = z.enum(ERROR_CODES);
export type ErrorCode = z.infer<typeof ErrorCodeSchema>;

export const ApiErrorBodySchema = z.object({
  error: z.object({
    code: ErrorCodeSchema,
    message: z.string(),
    details: z.unknown().optional(),
  }),
});
export type ApiErrorBody = z.infer<typeof ApiErrorBodySchema>;
