import { createApp } from "./app.js";
import { loadConfig } from "./config.js";
import { logger } from "./lib/logger.js";

const config = loadConfig();
const app = createApp({ config, provider: { name: "mock", model: "mock-rules-v1" } });
const server = app.listen(config.port, () => {
  logger.info("DocBench API listening", { port: config.port });
});

const shutdown = (): void => {
  server.close(() => process.exit(0));
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
