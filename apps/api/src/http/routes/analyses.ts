import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { CreateAnalysisRequestSchema } from "@docbench/shared";
import { runAnalysis, type PipelineDeps } from "../../analysis/pipeline.js";
import { AppError } from "../../lib/errors.js";

const IdParam = z.object({ id: z.string().min(1).max(100) });

export function analysesRouter(deps: PipelineDeps & { rateLimitPerMinute: number }): Router {
  const router = Router();
  const limiter = rateLimit({
    windowMs: 60_000,
    limit: deps.rateLimitPerMinute,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: (_req, _res, next) => next(new AppError("RATE_LIMITED", "Too many analyses in a short time. Wait a minute and try again.")),
  });

  router.post("/", limiter, async (req, res) => {
    const request = CreateAnalysisRequestSchema.parse(req.body);
    const result = await runAnalysis(deps, request);
    res.status(201).json(result);
  });

  router.get("/", (_req, res) => {
    res.json(deps.analyses.list());
  });

  router.get("/:id", (req, res) => {
    const { id } = IdParam.parse(req.params);
    const result = deps.analyses.get(id);
    if (!result) throw new AppError("NOT_FOUND", "Analysis not found.");
    res.json(result);
  });

  return router;
}
