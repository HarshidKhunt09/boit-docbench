import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readdirSync } from "node:fs";
import request from "supertest";
import {
  AnalysisListItemSchema,
  AnalysisResultSchema,
  DocumentDetailSchema,
  HealthResponseSchema,
  UploadResponseSchema,
  type AnalysisResult,
  type Finding,
  type UploadResponse,
} from "@docbench/shared";
import { buildTestApp, RUN_OCR, samplePath, type TestApp } from "./helpers.js";

const INSTRUCTION = "Identify inconsistencies between the application form and supporting documents";

describe("DocBench API (end to end, mock provider)", () => {
  let t: TestApp;
  let upload: UploadResponse;
  let result: AnalysisResult;
  const idOf = (name: string): string => upload.accepted.find((d) => d.originalName === name)!.id;

  beforeAll(async () => {
    t = buildTestApp({ config: { maxFiles: 20 } });
    let req = request(t.app).post("/api/documents");
    for (const dir of ["valid", "invalid"]) {
      for (const f of readdirSync(samplePath(dir)).sort()) req = req.attach("files", samplePath(`${dir}/${f}`));
    }
    const res = await req;
    expect(res.status).toBe(200);
    upload = UploadResponseSchema.parse(res.body);

    const ids = upload.accepted.filter((d) => d.originalName !== "passwd.txt").map((d) => d.id);
    const analysis = await request(t.app).post("/api/analyses").send({ instruction: INSTRUCTION, documentIds: ids });
    expect(analysis.status).toBe(201);
    result = AnalysisResultSchema.parse(analysis.body);
  });

  afterAll(async () => {
    await t.close();
  });

  it("reports health with the active provider and limits", async () => {
    const res = await request(t.app).get("/api/health");
    expect(HealthResponseSchema.parse(res.body)).toMatchObject({ ok: true, provider: "mock" });
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
  });

  it("accepts every valid sample and rejects every invalid one in the same batch", () => {
    const accepted = upload.accepted.map((d) => d.originalName).sort();
    const expectedValid = readdirSync(samplePath("valid")).filter((f) => RUN_OCR || !/\.(png|jpg)$/.test(f));
    expect(accepted).toEqual([...expectedValid, "passwd.txt"].sort());
    const codes = Object.fromEntries(upload.rejected.map((r) => [r.fileName, r.code]));
    expect(codes).toMatchObject({
      "binary-renamed.txt": "TYPE_MISMATCH",
      "blank-unreadable-image.png": "NO_TEXT",
      "corrupted-truncated.pdf": "UNREADABLE",
      "empty-file.pdf": "EMPTY_FILE",
      "fake-pdf-actually-text.pdf": "TYPE_MISMATCH",
      "malformed.csv": "UNREADABLE",
      "too-large-25mb.txt": "FILE_TOO_LARGE",
      "unsupported-archive.zip": "UNSUPPORTED_TYPE",
    });
    for (const r of upload.rejected) expect(r.message.length).toBeGreaterThan(15);
  });

  it("returns documents with their located segments", async () => {
    const res = await request(t.app).get(`/api/documents/${idOf("01-loan-application-form.pdf")}`);
    const doc = DocumentDetailSchema.parse(res.body);
    expect(doc.pageCount).toBe(2);
    expect(doc.segments.map((s) => s.locator)).toEqual(["p.1", "p.2"]);
    const list = await request(t.app).get("/api/documents");
    expect(list.body).toHaveLength(upload.accepted.length);
  });

  /* ----------------------- PRD §8 success criteria ----------------------- */

  const find = (re: RegExp): Finding => {
    const f = result.findings.find((x) => re.test(x.title));
    expect(f, `finding matching ${re}`).toBeDefined();
    return f!;
  };
  const expectSource = (f: Finding, file: string, quote: string): void => {
    const s = f.sources.find((x) => x.documentId === idOf(file) && x.quote.includes(quote));
    expect(s, `${f.title}: source ${file} quoting "${quote}"`).toBeDefined();
    expect(s!.verified).toBe(true);
    expect(s!.documentName).toBe(file);
  };

  it("keeps per-document results and separate cross-document findings", () => {
    expect(result.perDocument).toHaveLength(result.documents.length);
    expect(result.provider).toBe("mock");
    expect(result.stats.citationsVerified).toBe(result.stats.citationsTotal);
  });

  it("licence number mismatch: TL-2024-55812 vs TL-2024-55821", () => {
    const f = find(/licence number/i);
    expect(f).toMatchObject({ category: "discrepancy", severity: "high", kind: "ai_interpretation" });
    expectSource(f, "01-loan-application-form.pdf", "TL-2024-55812");
    expectSource(f, "02-trade-licence.txt", "TL-2024-55821");
    expect(f.sources.find((s) => s.documentId === idOf("02-trade-licence.txt"))!.locator).toBe("line 3");
  });

  it("revenue mismatch: INR 2.40 Cr declared vs 1.92 Cr audited", () => {
    const f = find(/revenue/i);
    expect(f.detail).toContain("2.40 Cr");
    expect(f.detail).toContain("1.92 Cr");
    expectSource(f, "01-loan-application-form.pdf", "INR 2,40,00,000");
    expectSource(f, "03-financial-statements.csv", "19200000");
    expect(f.sources.find((s) => s.documentId === idOf("03-financial-statements.csv"))!.locator).toBe("row 5");
  });

  it("address / PIN mismatch: 411001 vs 411002", () => {
    const f = find(/address/i);
    expectSource(f, "01-loan-application-form.pdf", "411001");
    expectSource(f, "02-trade-licence.txt", "411002");
  });

  it("name variations: Priya Raman vs Priya R. Raman; Northwind Bakery vs Northwind Bakeries", () => {
    const name = find(/applicant name/i);
    expectSource(name, "01-loan-application-form.pdf", "Priya Raman");
    expectSource(name, "02-trade-licence.txt", "Priya R. Raman");
    if (!RUN_OCR) return; // "Northwind Bakeries" only appears in the scanned bank statements
    const company = find(/company name/i);
    expectSource(company, "01-loan-application-form.pdf", "Northwind Bakery Pvt Ltd");
    expectSource(company, "04-bank-statement-scan.png", "Northwind Bakeries");
  });

  it("trade licence expired (31 Mar 2026) before the application date (04 Nov 2026)", () => {
    const f = find(/expired/i);
    expect(f).toMatchObject({ category: "risk", severity: "high" });
    expectSource(f, "02-trade-licence.txt", "31 March 2026");
    expectSource(f, "01-loan-application-form.pdf", "04 November 2026");
  });

  it('"Existing loans: None" contradicted by EMI debits and audited total debt', () => {
    const f = find(/existing loans/i);
    expectSource(f, "01-loan-application-form.pdf", "Existing loans outstanding: None");
    expectSource(f, "03-financial-statements.csv", "total_debt,1850000");
    if (RUN_OCR) expectSource(f, "04-bank-statement-scan.png", "EMI - Kestrel Finance");
  });

  it("missing: GST certificate and applicant signature", () => {
    expect(result.missing.map((m) => m.item)).toEqual(expect.arrayContaining(["GST certificate", "Applicant signature"]));
    const gst = find(/GST certificate/);
    expectSource(gst, "01-loan-application-form.pdf", "GST certificate");
    expectSource(gst, "06-kyc-note.md", "GST certificate not yet received");
    expectSource(find(/signature/i), "01-loan-application-form.pdf", "not signed");
  });

  it("labels comparisons and judgements as interpretations, single-document statements as facts", () => {
    for (const f of result.findings) {
      const docs = new Set(f.sources.map((s) => s.documentId)).size;
      if (docs > 1 || ["discrepancy", "risk", "insight"].includes(f.category)) expect(f.kind, f.title).toBe("ai_interpretation");
    }
    expect(find(/expired/i).kind).toBe("ai_interpretation");
    expect(find(/GST certificate/).kind).toBe("ai_interpretation");
    expect(find(/signature/i).kind).toBe("extracted_fact");
  });

  it("employee count mismatch: 42 vs 38", () => {
    const f = find(/employee/i);
    expectSource(f, "01-loan-application-form.pdf", "Number of employees: 42");
    expectSource(f, "03-financial-statements.csv", "employees,38");
  });

  it("does not confuse the competitor's figures with the applicant's", () => {
    find(/different company/i);
    const revenue = result.comparison.find((r) => r.field === "annual_revenue")!;
    expect(revenue.cells.find((c) => c.documentId === idOf("05-competitor-financials.csv"))!.value).toBeNull();
    expect(revenue.cells.find((c) => c.documentId === idOf("03-financial-statements.csv"))!.value).toBe("INR 1,92,00,000");
    expect(new Set(result.comparison.map((r) => r.field)).size).toBe(result.comparison.length);
  });

  it("warns that the large policy document was truncated", () => {
    expect(result.perDocument.find((p) => p.documentName === "07-large-lending-policy.txt")!.truncated).toBe(true);
    expect(result.warnings.some((w) => w.includes("07-large-lending-policy.txt"))).toBe(true);
  });

  it("finds the policy clause on unsecured exposure when asked", async () => {
    const res = await request(t.app)
      .post("/api/analyses")
      .send({ instruction: "What is the unsecured exposure limit, and does the requested loan fit?", documentIds: [idOf("07-large-lending-policy.txt"), idOf("01-loan-application-form.pdf")] });
    const r = AnalysisResultSchema.parse(res.body);
    const f = r.findings[0]!;
    expect(f.title).toMatch(/unsecured exposure/i);
    expect(f.sources[0]).toMatchObject({ verified: true, locator: "line 2353" });
    expect(f.sources[0]!.quote).toContain("Clause 2350-A");
  });

  it("compares two companies when asked about financial position", async () => {
    const res = await request(t.app)
      .post("/api/analyses")
      .send({ instruction: "Compare the financial position of the two companies", documentIds: [idOf("03-financial-statements.csv"), idOf("05-competitor-financials.csv")] });
    const r = AnalysisResultSchema.parse(res.body);
    expect(r.findings[0]!.title).toMatch(/financial position/i);
    expect(r.comparison.some((c) => c.field === "company_annual_revenue")).toBe(true);
  });

  it("stores analyses for history", async () => {
    const list = await request(t.app).get("/api/analyses");
    const items = list.body.map((x: unknown) => AnalysisListItemSchema.parse(x));
    expect(items.length).toBeGreaterThanOrEqual(1);
    const again = await request(t.app).get(`/api/analyses/${result.id}`);
    expect(AnalysisResultSchema.parse(again.body).findings).toHaveLength(result.findings.length);
    const rows = t.db.prepare("SELECT COUNT(*) AS n FROM finding_sources fs JOIN findings f ON f.id = fs.finding_id WHERE f.analysis_id = ?").get(result.id) as { n: number };
    expect(Number(rows.n)).toBe(result.findings.reduce((n, f) => n + f.sources.length, 0));
  });
});

describe("API errors", () => {
  let t: TestApp;
  beforeAll(() => {
    t = buildTestApp({ config: { maxFiles: 2 } });
  });
  afterAll(async () => {
    await t.close();
  });

  it("validates analysis requests", async () => {
    const res = await request(t.app).post("/api/analyses").send({ instruction: "hi", documentIds: [] });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("returns 404 for unknown documents in an analysis", async () => {
    const res = await request(t.app).post("/api/analyses").send({ instruction: INSTRUCTION, documentIds: ["doc_nope"] });
    expect(res.status).toBe(404);
    expect(res.body.error).toMatchObject({ code: "NOT_FOUND", details: { missing: ["doc_nope"] } });
  });

  it("rejects uploads without files", async () => {
    const res = await request(t.app).post("/api/documents").field("note", "x");
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("NO_FILES");
  });

  it("rejects files beyond the per-request limit individually", async () => {
    const res = await request(t.app)
      .post("/api/documents")
      .attach("files", samplePath("valid/02-trade-licence.txt"))
      .attach("files", samplePath("valid/06-kyc-note.md"))
      .attach("files", samplePath("valid/03-financial-statements.csv"));
    expect(res.status).toBe(200);
    expect(res.body.accepted).toHaveLength(2);
    expect(res.body.rejected).toEqual([expect.objectContaining({ fileName: "03-financial-statements.csv", code: "TOO_MANY_FILES" })]);
  });

  it("deletes documents", async () => {
    const up = await request(t.app).post("/api/documents").attach("files", samplePath("valid/06-kyc-note.md"));
    const id = up.body.accepted[0].id as string;
    expect((await request(t.app).delete(`/api/documents/${id}`)).status).toBe(204);
    expect((await request(t.app).get(`/api/documents/${id}`)).status).toBe(404);
  });

  it("returns JSON errors for bad JSON, oversized bodies and unknown routes", async () => {
    const bad = await request(t.app).post("/api/analyses").set("content-type", "application/json").send("{oops");
    expect(bad.body.error.code).toBe("VALIDATION_ERROR");
    const big = await request(t.app).post("/api/analyses").send({ instruction: "x".repeat(200_000), documentIds: ["a"] });
    expect(big.status).toBe(413);
    expect(big.body.error.code).toBe("PAYLOAD_TOO_LARGE");
    const missing = await request(t.app).get("/api/nope");
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe("NOT_FOUND");
  });

  it("answers 500 (not 400) when a stored analysis can no longer be read, and tolerates damaged warnings", async () => {
    const up = await request(t.app).post("/api/documents").attach("files", samplePath("valid/06-kyc-note.md"));
    const id = up.body.accepted[0].id as string;
    const done = await request(t.app).post("/api/analyses").send({ instruction: INSTRUCTION, documentIds: [id] });
    t.db.prepare("UPDATE analyses SET result_json = ? WHERE id = ?").run('{"id": 1}', done.body.id as string);
    const res = await request(t.app).get(`/api/analyses/${done.body.id as string}`);
    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe("INTERNAL_ERROR");
    t.db.prepare("UPDATE documents SET warnings_json = ? WHERE id = ?").run("{oops", id);
    const doc = await request(t.app).get(`/api/documents/${id}`);
    expect(doc.status).toBe(200);
    expect(doc.body.warnings).toEqual([]);
  });

  it("rate limits uploads", async () => {
    const limited = buildTestApp({ config: { uploadRateLimitPerMinute: 1 } });
    await request(limited.app).post("/api/documents").attach("files", samplePath("valid/06-kyc-note.md"));
    const res = await request(limited.app).post("/api/documents").attach("files", samplePath("valid/06-kyc-note.md"));
    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe("RATE_LIMITED");
    expect((await request(limited.app).get("/api/documents")).status).toBe(200);
    await limited.close();
  });

  it("rate limits analyses", async () => {
    const limited = buildTestApp({ config: { analysisRateLimitPerMinute: 1 } });
    await request(limited.app).post("/api/analyses").send({ instruction: INSTRUCTION, documentIds: ["a"] });
    const res = await request(limited.app).post("/api/analyses").send({ instruction: INSTRUCTION, documentIds: ["a"] });
    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe("RATE_LIMITED");
    await limited.close();
  });
});
