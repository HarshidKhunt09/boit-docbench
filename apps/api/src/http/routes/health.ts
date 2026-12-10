import { Router } from "express";
import { EXTENSION_TO_FORMAT, type HealthResponse, type ProviderName } from "@docbench/shared";
import type { AppConfig } from "../../config.js";

export function healthRouter(config: AppConfig, provider: { name: ProviderName; model: string }): Router {
  const router = Router();
  router.get("/", (_req, res) => {
    const body: HealthResponse = {
      ok: true,
      provider: provider.name,
      model: provider.model,
      limits: {
        maxFileMb: config.maxFileMb,
        maxFiles: config.maxFiles,
        acceptedExtensions: Object.keys(EXTENSION_TO_FORMAT),
      },
    };
    res.json(body);
  });
  return router;
}
