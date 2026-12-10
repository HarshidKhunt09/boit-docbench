import type { ErrorRequestHandler, RequestHandler } from "express";
import multer from "multer";
import { ZodError } from "zod";
import type { ApiErrorBody } from "@docbench/shared";
import { AppError, isAppError } from "../../lib/errors.js";
import { logger } from "../../lib/logger.js";

/** Convert any thrown value into an AppError that is safe to return. */
export function toAppError(err: unknown): AppError {
  if (isAppError(err)) return err;
  if (err instanceof ZodError) {
    return new AppError("VALIDATION_ERROR", err.issues[0]?.message ?? "Invalid request", {
      details: err.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
    });
  }
  if (err instanceof multer.MulterError) {
    switch (err.code) {
      case "LIMIT_FILE_SIZE":
        return new AppError("PAYLOAD_TOO_LARGE", "A file in this upload is far larger than the allowed size.");
      case "LIMIT_FILE_COUNT":
        return new AppError("TOO_MANY_FILES", "Too many files in one upload.");
      default:
        return new AppError("VALIDATION_ERROR", `Upload could not be processed (${err.code}).`);
    }
  }
  if (typeof err === "object" && err !== null && "type" in err) {
    const type = (err as { type?: unknown }).type;
    if (type === "entity.too.large") return new AppError("PAYLOAD_TOO_LARGE", "Request body is too large.");
    if (type === "entity.parse.failed") return new AppError("VALIDATION_ERROR", "Request body is not valid JSON.");
  }
  return new AppError("INTERNAL_ERROR", "Something went wrong on the server. Please try again.");
}

export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  const appErr = toAppError(err);
  if (appErr.status >= 500) {
    logger.error("request failed", {
      method: req.method,
      path: req.path,
      code: appErr.code,
      error: err instanceof Error ? err.stack ?? err.message : String(err),
    });
  }
  const body: ApiErrorBody = { error: { code: appErr.code, message: appErr.message } };
  if (appErr.details !== undefined) body.error.details = appErr.details;
  res.status(appErr.status).json(body);
};

export const notFoundHandler: RequestHandler = (req, _res, next) => {
  next(new AppError("NOT_FOUND", `No route for ${req.method} ${req.path}`));
};
