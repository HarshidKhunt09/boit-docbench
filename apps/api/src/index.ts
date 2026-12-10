import { createProvider } from "./analysis/providers/index.js";
import { createApp } from "./app.js";
import { loadConfig } from "./config.js";
import { openDatabase } from "./db/client.js";
import { createTesseractEngine } from "./ingestion/extractors/image.js";
import { logger } from "./lib/logger.js";

const config = loadConfig();
const db = openDatabase(config.dbPath);
const ocr = createTesseractEngine({ cachePath: config.tessdataDir, timeoutMs: config.ocrTimeoutMs });
const provider = createProvider(config);
const app = createApp({ config, db, ocr, provider });
const server = app.listen(config.port, config.host, () => {
  logger.info("DocBench API listening", {
    url: `http://${config.host.includes(":") ? `[${config.host}]` : config.host}:${config.port}`,
    provider: provider.name,
    model: provider.model,
  });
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
