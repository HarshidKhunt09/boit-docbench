import type { Request, RequestHandler } from "express";
import multer from "multer";
import type { IncomingFile } from "../../ingestion/ingest.js";

const ACCEPTED_FIELDS = new Set(["files", "files[]"]);

/**
 * Memory storage that keeps at most `maxFileBytes + 1` bytes per file. Bigger files are drained
 * (not buffered) and reported with their real size, so they become a per-file FILE_TOO_LARGE
 * rejection instead of failing the whole batch. Files beyond `maxFiles` are drained the same way.
 */
function boundedMemoryStorage(maxFileBytes: number, maxFiles: number): multer.StorageEngine {
  const counts = new WeakMap<Request, number>();
  return {
    _handleFile(req, file, cb) {
      const index = counts.get(req) ?? 0;
      counts.set(req, index + 1);
      const overLimit = index >= maxFiles || !ACCEPTED_FIELDS.has(file.fieldname);
      const parts: Buffer[] = [];
      let size = 0;
      let kept = 0;
      file.stream.on("data", (chunk: Buffer) => {
        size += chunk.length;
        if (!overLimit && kept <= maxFileBytes) {
          parts.push(chunk);
          kept += chunk.length;
        }
      });
      file.stream.on("error", (err) => cb(err));
      file.stream.on("end", () => {
        const tooLarge = size > maxFileBytes;
        const buffer = overLimit || tooLarge ? Buffer.alloc(0) : Buffer.concat(parts);
        cb(null, { buffer, size, ...({ overLimit } as object) });
      });
    },
    _removeFile(_req, file, cb) {
      (file as { buffer?: Buffer }).buffer = Buffer.alloc(0);
      cb(null);
    },
  };
}

export function uploadMiddleware(opts: { maxFileBytes: number; maxFiles: number }): RequestHandler {
  return multer({
    storage: boundedMemoryStorage(opts.maxFileBytes, opts.maxFiles),
    limits: {
      // hard caps: beyond these the whole request is refused (413 / 400)
      fileSize: opts.maxFileBytes * 5,
      files: opts.maxFiles * 3,
      fields: 10,
      parts: opts.maxFiles * 3 + 10,
    },
  }).any();
}

/** Turn multer's files into ingestion inputs (fixing latin1-decoded UTF-8 names). */
export function toIncomingFiles(files: Express.Multer.File[] | undefined): IncomingFile[] {
  return (files ?? [])
    .filter((f) => ACCEPTED_FIELDS.has(f.fieldname))
    .map((f) => ({
      originalName: decodeName(f.originalname),
      buffer: f.buffer,
      size: f.size,
      overLimit: (f as unknown as { overLimit?: boolean }).overLimit === true,
    }));
}

function decodeName(name: string): string {
  const utf8 = Buffer.from(name, "latin1").toString("utf8");
  return /[\u0080-ÿ]/.test(name) && !utf8.includes("�") ? utf8 : name;
}
