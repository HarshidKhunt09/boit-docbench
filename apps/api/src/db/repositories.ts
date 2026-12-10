import {
  AnalysisResultSchema,
  DocumentFormatSchema,
  type AnalysisListItem,
  type AnalysisResult,
  type DocumentDetail,
  type DocumentFormat,
  type DocumentSegment,
  type DocumentSummary,
} from "@docbench/shared";
import { z } from "zod";
import { AppError } from "../lib/errors.js";
import { newId } from "../lib/ids.js";
import { logger } from "../lib/logger.js";
import { transaction, type Db } from "./client.js";

/* ---------------------------- row types ---------------------------- */

interface DocumentRow {
  id: string;
  original_name: string;
  format: string;
  mime_type: string;
  size_bytes: number;
  sha256: string;
  page_count: number;
  char_count: number;
  chunk_count: number;
  warnings_json: string;
  created_at: string;
}

export interface StoredChunk {
  seq: number;
  locatorStart: string;
  locatorEnd: string;
  text: string;
}

export interface NewDocument {
  id: string;
  originalName: string;
  format: DocumentFormat;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  pageCount: number;
  charCount: number;
  warnings: string[];
  segments: DocumentSegment[];
  chunks: StoredChunk[];
}

const WarningsSchema = z.array(z.string());

/** Stored warnings; a damaged value shows as no warnings rather than breaking the document list. */
function parseWarnings(json: string): string[] {
  try {
    const parsed = WarningsSchema.safeParse(JSON.parse(json));
    if (parsed.success) return parsed.data;
  } catch {
    // fall through
  }
  logger.warn("ignoring unreadable stored document warnings");
  return [];
}

const toSummary = (r: DocumentRow): DocumentSummary => ({
  id: r.id,
  originalName: r.original_name,
  format: DocumentFormatSchema.parse(r.format),
  mimeType: r.mime_type,
  sizeBytes: r.size_bytes,
  pageCount: r.page_count,
  charCount: r.char_count,
  chunkCount: r.chunk_count,
  warnings: parseWarnings(r.warnings_json),
  createdAt: r.created_at,
});

/* ---------------------------- documents ---------------------------- */

export function createDocumentRepo(db: Db) {
  const insertDoc = db.prepare(
    `INSERT INTO documents (id, original_name, format, mime_type, size_bytes, sha256, page_count, char_count, chunk_count, warnings_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  const insertSeg = db.prepare(
    `INSERT INTO document_segments (id, document_id, seq, locator, text) VALUES (?, ?, ?, ?, ?)`,
  );
  const insertChunk = db.prepare(
    `INSERT INTO chunks (id, document_id, seq, locator_start, locator_end, text) VALUES (?, ?, ?, ?, ?, ?)`,
  );
  const selectAll = db.prepare(`SELECT * FROM documents ORDER BY created_at DESC, rowid DESC`);
  const selectOne = db.prepare(`SELECT * FROM documents WHERE id = ?`);
  const selectSegs = db.prepare(`SELECT seq, locator, text FROM document_segments WHERE document_id = ? ORDER BY seq`);
  const selectChunks = db.prepare(
    `SELECT seq, locator_start, locator_end, text FROM chunks WHERE document_id = ? ORDER BY seq`,
  );
  const deleteOne = db.prepare(`DELETE FROM documents WHERE id = ?`);

  return {
    insert(doc: NewDocument): DocumentSummary {
      const createdAt = new Date().toISOString();
      transaction(db, () => {
        insertDoc.run(
          doc.id, doc.originalName, doc.format, doc.mimeType, doc.sizeBytes, doc.sha256,
          doc.pageCount, doc.charCount, doc.chunks.length, JSON.stringify(doc.warnings), createdAt,
        );
        for (const s of doc.segments) insertSeg.run(newId("seg"), doc.id, s.seq, s.locator, s.text);
        for (const c of doc.chunks) insertChunk.run(newId("chk"), doc.id, c.seq, c.locatorStart, c.locatorEnd, c.text);
      });
      return { ...toSummary(selectOne.get(doc.id) as unknown as DocumentRow) };
    },
    list(): DocumentSummary[] {
      return (selectAll.all() as unknown as DocumentRow[]).map(toSummary);
    },
    get(id: string): DocumentSummary | null {
      const row = selectOne.get(id) as unknown as DocumentRow | undefined;
      return row ? toSummary(row) : null;
    },
    getDetail(id: string): DocumentDetail | null {
      const summary = this.get(id);
      if (!summary) return null;
      return { ...summary, segments: this.segments(id) };
    },
    segments(id: string): DocumentSegment[] {
      return selectSegs.all(id) as unknown as DocumentSegment[];
    },
    chunks(id: string): StoredChunk[] {
      return (selectChunks.all(id) as unknown as Array<{ seq: number; locator_start: string; locator_end: string; text: string }>).map(
        (r) => ({ seq: r.seq, locatorStart: r.locator_start, locatorEnd: r.locator_end, text: r.text }),
      );
    },
    delete(id: string): boolean {
      return Number(deleteOne.run(id).changes) > 0;
    },
  };
}
export type DocumentRepo = ReturnType<typeof createDocumentRepo>;

/* ---------------------------- analyses ----------------------------- */

export function createAnalysisRepo(db: Db) {
  const insertAnalysis = db.prepare(
    `INSERT INTO analyses (id, instruction, provider, model, status, result_json, error, duration_ms, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  const insertLink = db.prepare(`INSERT INTO analysis_documents (analysis_id, document_id) VALUES (?, ?)`);
  const insertFinding = db.prepare(
    `INSERT INTO findings (id, analysis_id, category, severity, kind, title, detail, confidence) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  const insertSource = db.prepare(
    `INSERT INTO finding_sources (id, finding_id, document_id, locator, quote, verified) VALUES (?, ?, ?, ?, ?, ?)`,
  );
  const selectList = db.prepare(
    `SELECT a.id, a.instruction, a.provider, a.created_at,
            (SELECT COUNT(*) FROM analysis_documents d WHERE d.analysis_id = a.id) AS document_count,
            (SELECT COUNT(*) FROM findings f WHERE f.analysis_id = a.id) AS finding_count
       FROM analyses a WHERE a.status = 'completed' ORDER BY a.created_at DESC, a.rowid DESC LIMIT 100`,
  );
  const selectResult = db.prepare(`SELECT result_json FROM analyses WHERE id = ? AND status = 'completed'`);
  const docExists = db.prepare(`SELECT 1 FROM documents WHERE id = ?`);

  return {
    saveCompleted(result: AnalysisResult): void {
      transaction(db, () => {
        insertAnalysis.run(
          result.id, result.instruction, result.provider, result.model, "completed",
          JSON.stringify(result), null, result.stats.durationMs, result.createdAt,
        );
        // a document deleted while the analysis ran keeps its name in the stored result only
        for (const d of result.documents) if (docExists.get(d.id)) insertLink.run(result.id, d.id);
        for (const f of result.findings) {
          insertFinding.run(f.id, result.id, f.category, f.severity, f.kind, f.title, f.detail, f.confidence);
          for (const s of f.sources) {
            const documentId = docExists.get(s.documentId) ? s.documentId : null;
            insertSource.run(newId("src"), f.id, documentId, s.locator, s.quote, s.verified ? 1 : 0);
          }
        }
      });
    },
    saveFailed(input: { id: string; instruction: string; provider: string; model: string; error: string; durationMs: number }): void {
      insertAnalysis.run(
        input.id, input.instruction, input.provider, input.model, "failed", null, input.error,
        input.durationMs, new Date().toISOString(),
      );
    },
    list(): AnalysisListItem[] {
      return (selectList.all() as unknown as Array<{
        id: string; instruction: string; provider: string; created_at: string; document_count: number; finding_count: number;
      }>).map((r) => ({
        id: r.id,
        instruction: r.instruction,
        createdAt: r.created_at,
        provider: r.provider === "openai" ? "openai" : "mock",
        documentCount: Number(r.document_count),
        findingCount: Number(r.finding_count),
      }));
    },
    get(id: string): AnalysisResult | null {
      const row = selectResult.get(id) as unknown as { result_json: string } | undefined;
      if (!row) return null;
      // a stored result that no longer parses is a server-side fault, not a bad request
      let json: unknown;
      try {
        json = JSON.parse(row.result_json);
      } catch (cause) {
        throw new AppError("INTERNAL_ERROR", "The stored analysis could not be read.", { cause });
      }
      const parsed = AnalysisResultSchema.safeParse(json);
      if (!parsed.success) {
        throw new AppError("INTERNAL_ERROR", "The stored analysis could not be read.", { cause: parsed.error });
      }
      return parsed.data;
    },
  };
}
export type AnalysisRepo = ReturnType<typeof createAnalysisRepo>;
