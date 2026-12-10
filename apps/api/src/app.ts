import cors from "cors";
import express, { type Express } from "express";
import helmet from "helmet";
import type { AppConfig } from "./config.js";
import type { Db } from "./db/client.js";
import { createAnalysisRepo, createDocumentRepo } from "./db/repositories.js";
import { errorHandler, notFoundHandler } from "./http/middleware/errors.js";
import { analysesRouter } from "./http/routes/analyses.js";
import { documentsRouter } from "./http/routes/documents.js";
import { healthRouter } from "./http/routes/health.js";
import { CONTENT_SECURITY_POLICY, serveWebApp } from "./http/webApp.js";
import { createExtractors, type OcrEngine } from "./ingestion/extractors/index.js";
import type { LlmProvider } from "./analysis/providers/types.js";

export interface AppDeps {
  config: AppConfig;
  db: Db;
  ocr: OcrEngine;
  provider: LlmProvider;
}

/** Build the Express app. All dependencies are injected so tests can swap them. */
export function createApp(deps: AppDeps): Express {
  const { config, db } = deps;
  const documents = createDocumentRepo(db);
  const analyses = createAnalysisRepo(db);

  const app = express();
  app.disable("x-powered-by");
  app.use(helmet({ contentSecurityPolicy: CONTENT_SECURITY_POLICY }));
  app.use(cors({ origin: config.corsOrigin }));
  app.use(express.json({ limit: "100kb" }));

  app.use("/api/health", healthRouter(config, deps.provider));
  app.use(
    "/api/documents",
    documentsRouter({
      documents,
      extractors: createExtractors(deps.ocr),
      maxFileBytes: Math.round(config.maxFileMb * 1024 * 1024),
      maxFiles: config.maxFiles,
      rateLimitPerMinute: config.uploadRateLimitPerMinute,
    }),
  );

  app.use(
    "/api/analyses",
    analysesRouter({
      documents,
      analyses,
      provider: deps.provider,
      maxDocChars: config.maxDocChars,
      analysisTimeoutMs: config.analysisTimeoutMs,
      concurrency: config.aiConcurrency,
      rateLimitPerMinute: config.analysisRateLimitPerMinute,
    }),
  );

  // production: the built web app on the same origin (no-op in development and tests)
  serveWebApp(app, config.webDistDir);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
