import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Express } from "express";
import { MockProvider } from "../src/analysis/providers/mock.js";
import type { LlmProvider } from "../src/analysis/providers/types.js";
import { createApp } from "../src/app.js";
import { testConfig, type AppConfig } from "../src/config.js";
import { openDatabase, type Db } from "../src/db/client.js";
import { createTesseractEngine, type OcrEngine } from "../src/ingestion/extractors/image.js";

export const SAMPLES = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../test-files");
export const samplePath = (rel: string): string => path.join(SAMPLES, rel);
export const readSample = (rel: string): Buffer => readFileSync(samplePath(rel));

/** Real OCR needs the tesseract language data (downloaded once). Set SKIP_OCR_TESTS=1 offline. */
export const RUN_OCR = process.env.SKIP_OCR_TESTS !== "1";

/** An OCR engine that never reads anything: images are rejected, nothing hits the network. */
export const offlineOcr: OcrEngine = {
  recognize: async () => ({ text: "", confidence: 0 }),
  terminate: async () => undefined,
};

export interface TestApp {
  app: Express;
  db: Db;
  ocr: OcrEngine;
  config: AppConfig;
  close: () => Promise<void>;
}

export function buildTestApp(options: { config?: Partial<AppConfig>; provider?: LlmProvider; ocr?: OcrEngine } = {}): TestApp {
  const config = testConfig(options.config);
  const db = openDatabase(":memory:");
  const ocr = options.ocr ?? (RUN_OCR ? createTesseractEngine({ cachePath: config.tessdataDir, timeoutMs: 90_000 }) : offlineOcr);
  const app = createApp({ config, db, ocr, provider: options.provider ?? new MockProvider() });
  return {
    app,
    db,
    ocr,
    config,
    close: async () => {
      await ocr.terminate();
      db.close();
    },
  };
}
