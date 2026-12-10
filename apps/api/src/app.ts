import cors from "cors";
import express, { type Express } from "express";
import helmet from "helmet";
import type { ProviderName } from "@docbench/shared";
import type { AppConfig } from "./config.js";
import { errorHandler, notFoundHandler } from "./http/middleware/errors.js";
import { healthRouter } from "./http/routes/health.js";

export interface AppDeps {
  config: AppConfig;
  provider: { name: ProviderName; model: string };
}

/** Build the Express app. All dependencies are injected so tests can swap them. */
export function createApp(deps: AppDeps): Express {
  const { config } = deps;
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", false);
  app.use(helmet());
  app.use(cors({ origin: config.corsOrigin }));
  app.use(express.json({ limit: "100kb" }));

  app.use("/api/health", healthRouter(config, deps.provider));

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
