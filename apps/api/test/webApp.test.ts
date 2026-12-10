import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { buildTestApp, offlineOcr, type TestApp } from "./helpers.js";

describe("serving the built web app", () => {
  let dir: string;
  let t: TestApp;

  beforeAll(() => {
    dir = mkdtempSync(path.join(tmpdir(), "docbench-web-"));
    mkdirSync(path.join(dir, "assets"));
    writeFileSync(path.join(dir, "index.html"), '<!doctype html><div id="root"></div><script type="module" src="/assets/app.js"></script>');
    writeFileSync(path.join(dir, "assets", "app.js"), "console.log('app');");
    t = buildTestApp({ ocr: offlineOcr, config: { webDistDir: dir } });
  });

  afterAll(async () => {
    await t.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it("serves index.html at / and for client-side routes", async () => {
    for (const p of ["/", "/analyses/ana_123"]) {
      const res = await request(t.app).get(p).set("accept", "text/html");
      expect(res.status, p).toBe(200);
      expect(res.headers["content-type"]).toMatch(/text\/html/);
      expect(res.text).toContain('<div id="root">');
    }
  });

  it("serves hashed assets with long caching and a CSP that allows them", async () => {
    const res = await request(t.app).get("/assets/app.js");
    expect(res.status).toBe(200);
    expect(res.headers["cache-control"]).toContain("immutable");
    const csp = (await request(t.app).get("/")).headers["content-security-policy"] as string;
    expect(csp).toContain("script-src 'self'");
    expect(csp).toContain("style-src 'self' 'unsafe-inline'");
    expect(csp).toContain("font-src 'self' data:");
    expect(csp).not.toContain("upgrade-insecure-requests");
  });

  it("keeps API routes and errors as JSON", async () => {
    expect((await request(t.app).get("/api/health")).body.ok).toBe(true);
    const missing = await request(t.app).get("/api/nope").set("accept", "text/html");
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe("NOT_FOUND");
    expect((await request(t.app).get("/assets/missing.js").set("accept", "application/javascript")).status).toBe(404);
  });

  it("does nothing when there is no build", async () => {
    const plain = buildTestApp({ ocr: offlineOcr, config: { webDistDir: path.join(dir, "nope") } });
    const res = await request(plain.app).get("/").set("accept", "text/html");
    expect(res.status).toBe(404);
    await plain.close();
  });
});
