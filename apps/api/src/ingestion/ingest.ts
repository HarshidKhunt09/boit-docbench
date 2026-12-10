import { createHash } from "node:crypto";
import type { DocumentSummary, RejectedFile } from "@docbench/shared";
import type { DocumentRepo } from "../db/repositories.js";
import { newId } from "../lib/ids.js";
import { logger } from "../lib/logger.js";
import { buildChunks, buildSegments } from "./chunk.js";
import type { ExtractorRegistry } from "./extractors/index.js";
import { RejectionError, sanitizeFileName, validateFile } from "./validate.js";

export interface IncomingFile {
  originalName: string;
  buffer: Buffer;
  /** Real size; may exceed buffer.length when the upload was cut off at the size limit. */
  size: number;
  /** Set when the file arrived after the per-request file limit. */
  overLimit?: boolean;
}

export type IngestOutcome = { ok: true; document: DocumentSummary } | { ok: false; rejected: RejectedFile };

export interface IngestDeps {
  documents: DocumentRepo;
  extractors: ExtractorRegistry;
  maxFileBytes: number;
  maxFiles: number;
}

/** validate -> extract -> segment/chunk -> persist. Never throws for bad files. */
export async function ingestFile(deps: IngestDeps, file: IncomingFile): Promise<IngestOutcome> {
  const fileName = sanitizeFileName(file.originalName);
  try {
    if (file.overLimit) {
      throw new RejectionError("TOO_MANY_FILES", `Only ${deps.maxFiles} files can be uploaded at once; this one was skipped.`);
    }
    const validated = await validateFile(fileName, file.buffer, file.size, deps.maxFileBytes);
    const extracted = await deps.extractors[validated.format]({ format: validated.format, buffer: file.buffer, text: validated.text });
    const segments = buildSegments(extracted.units);
    const chunks = buildChunks(extracted.units);
    const charCount = segments.reduce((n, s) => n + s.text.length, 0) + Math.max(0, segments.length - 1);
    const document = deps.documents.insert({
      id: newId("doc"),
      originalName: fileName,
      format: validated.format,
      mimeType: validated.mimeType,
      sizeBytes: file.size,
      sha256: createHash("sha256").update(file.buffer).digest("hex"),
      pageCount: extracted.pageCount,
      charCount,
      warnings: extracted.warnings,
      segments,
      chunks,
    });
    return { ok: true, document };
  } catch (err) {
    if (err instanceof RejectionError) return { ok: false, rejected: { fileName, code: err.code, message: err.message } };
    logger.error("unexpected ingestion failure", { error: err instanceof Error ? err.message : String(err) });
    return { ok: false, rejected: { fileName, code: "UNREADABLE", message: "The file could not be processed." } };
  }
}
