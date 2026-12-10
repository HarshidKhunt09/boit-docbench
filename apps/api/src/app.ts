import cors from "cors";
import express, { type Express } from "express";
import helmet from "helmet";
import type { ProviderName } from "@docbench/shared";
import type { AppConfig } from "./config.js";
import type { Db } from "./db/client.js";
import { createAnalysisRepo, createDocumentRepo } from "./db/repositories.js";
import { errorHandler, notFoundHandler } from "./http/middleware/errors.js";
import { documentsRouter } from "./http/routes/documents.js";
import { healthRouter } from "./http/routes/health.js";
import { createExtractors, type OcrEngine } from "./ingestion/extractors/index.js";

export interface AppDeps {
  config: AppConfig;
  db: Db;
  ocr: OcrEngine;
  provider: { name: ProviderName; model: string };
}

/** Build the Express app. All dependencies are injected so tests can swap them. */
export function createApp(deps: AppDeps): Express {
  const { config, db } = deps;
  const documents = createDocumentRepo(db);
  createAnalysisRepo(db);

  const app = express();
  app.disable("x-powered-by");
  app.use(helmet());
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
    }),
  );

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
