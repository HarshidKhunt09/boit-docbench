import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    globalSetup: ["test/globalSetup.ts"],
    environment: "node",
    // OCR (tesseract.js) and the 25 MB upload make a few tests slow.
    testTimeout: 120_000,
    hookTimeout: 120_000,
    pool: "forks",
  },
});
