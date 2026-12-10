import { describe, expect, it } from "vitest";
import { loadConfig } from "../src/config.js";

describe("configuration", () => {
  it("binds to loopback by default and reads every limit from the environment", () => {
    const defaults = loadConfig({});
    expect(defaults).toMatchObject({ host: "127.0.0.1", port: 8787, uploadRateLimitPerMinute: 30, analysisTimeoutMs: 120_000, aiConcurrency: 3 });
    const custom = loadConfig({ HOST: "0.0.0.0", UPLOAD_RATE_LIMIT: "5", ANALYSIS_TIMEOUT_MS: "90000", AI_CONCURRENCY: "2" });
    expect(custom).toMatchObject({ host: "0.0.0.0", uploadRateLimitPerMinute: 5, analysisTimeoutMs: 90_000, aiConcurrency: 2 });
  });

  it("rejects invalid values with a readable error", () => {
    expect(() => loadConfig({ AI_CONCURRENCY: "0" })).toThrow(/aiConcurrency/);
  });
});
