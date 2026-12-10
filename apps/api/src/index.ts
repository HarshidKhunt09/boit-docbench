import { createApp } from "./app.js";
import { loadConfig } from "./config.js";
import { openDatabase } from "./db/client.js";
import { createTesseractEngine } from "./ingestion/extractors/image.js";
import { logger } from "./lib/logger.js";

const config = loadConfig();
const db = openDatabase(config.dbPath);
const ocr = createTesseractEngine({ cachePath: config.tessdataDir, timeoutMs: config.ocrTimeoutMs });
const app = createApp({ config, db, ocr, provider: { name: "mock", model: "mock-rules-v1" } });
const server = app.listen(config.port, () => {
  logger.info("DocBench API listening", { port: config.port });
});

const shutdown = (): void => {
  server.close(() => {
    void ocr.terminate().finally(() => {
      db.close();
      process.exit(0);
    });
  });
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
