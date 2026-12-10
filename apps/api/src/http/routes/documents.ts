import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import type { DocumentSummary, RejectedFile, UploadResponse } from "@docbench/shared";
import type { DocumentRepo } from "../../db/repositories.js";
import { ingestFile, type IngestDeps } from "../../ingestion/ingest.js";
import { AppError } from "../../lib/errors.js";
import { toIncomingFiles, uploadMiddleware } from "../middleware/upload.js";

const IdParam = z.object({ id: z.string().min(1).max(100) });

export function documentsRouter(deps: IngestDeps & { documents: DocumentRepo; rateLimitPerMinute: number }): Router {
  const router = Router();
  const limiter = rateLimit({
    windowMs: 60_000,
    limit: deps.rateLimitPerMinute,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: (_req, _res, next) => next(new AppError("RATE_LIMITED", "Too many uploads in a short time. Wait a minute and try again.")),
  });

  // uploads are processed one file at a time (OCR is serial); the limiter bounds requests per client
  router.post("/", limiter, uploadMiddleware({ maxFileBytes: deps.maxFileBytes, maxFiles: deps.maxFiles }), async (req, res) => {
    const files = toIncomingFiles(req.files as Express.Multer.File[] | undefined);
    if (files.length === 0) {
      throw new AppError("NO_FILES", 'No files were sent. Use multipart field "files".');
    }
    const accepted: DocumentSummary[] = [];
    const rejected: RejectedFile[] = [];
    // sequential on purpose: bounds memory and OCR load
    for (const file of files) {
      const outcome = await ingestFile(deps, file);
      if (outcome.ok) accepted.push(outcome.document);
      else rejected.push(outcome.rejected);
    }
    const body: UploadResponse = { accepted, rejected };
    res.status(200).json(body);
  });

  router.get("/", (_req, res) => {
    res.json(deps.documents.list());
  });

  router.get("/:id", (req, res) => {
    const { id } = IdParam.parse(req.params);
    const doc = deps.documents.getDetail(id);
    if (!doc) throw new AppError("NOT_FOUND", "Document not found.");
    res.json(doc);
  });

  router.delete("/:id", (req, res) => {
    const { id } = IdParam.parse(req.params);
    if (!deps.documents.delete(id)) throw new AppError("NOT_FOUND", "Document not found.");
    res.status(204).end();
  });

  return router;
}
