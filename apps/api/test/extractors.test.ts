import { describe, expect, it } from "vitest";
import { buildChunks, buildSegments, formatLocatorRange } from "../src/ingestion/chunk.js";
import { extractCsv } from "../src/ingestion/extractors/csv.js";
import { createImageExtractor, OcrTimeoutError, OcrUnavailableError, type OcrEngine } from "../src/ingestion/extractors/image.js";
import { extractPdf } from "../src/ingestion/extractors/pdf.js";
import { extractText } from "../src/ingestion/extractors/text.js";
import { RejectionError } from "../src/ingestion/validate.js";
import { selectContext } from "../src/analysis/selectContext.js";
import { readSample } from "./helpers.js";

const text = (rel: string): string => readSample(rel).toString("utf8");

describe("pdf extractor", () => {
  it("keeps page boundaries as p.N locators", async () => {
    const res = await extractPdf({ format: "pdf", buffer: readSample("valid/01-loan-application-form.pdf"), text: null });
    expect(res.pageCount).toBe(2);
    const segments = buildSegments(res.units);
    expect(segments.map((s) => s.locator)).toEqual(["p.1", "p.2"]);
    expect(segments[0]!.text).toContain("Trade licence no: TL-2024-55812");
    expect(segments[1]!.text).toContain("Existing loans outstanding: None");
  });

  it("rejects a truncated PDF as unreadable", async () => {
    await expect(extractPdf({ format: "pdf", buffer: readSample("invalid/corrupted-truncated.pdf"), text: null })).rejects.toMatchObject({
      code: "UNREADABLE",
    });
  });
});

describe("csv extractor", () => {
  it("maps each row to a row N locator with the header as row 1", async () => {
    const res = await extractCsv({ format: "csv", buffer: Buffer.alloc(0), text: text("valid/03-financial-statements.csv") });
    const segments = buildSegments(res.units);
    expect(segments).toHaveLength(9);
    expect(segments[0]).toMatchObject({ locator: "row 1", text: "company,fiscal_year,metric,value_inr,source" });
    expect(segments[4]).toMatchObject({ locator: "row 5", text: "Northwind Bakery Pvt Ltd,FY2025-26,revenue,19200000,audited" });
  });

  it("accepts a single-column CSV", async () => {
    const res = await extractCsv({ format: "csv", buffer: Buffer.alloc(0), text: "invoice_id\nINV-001\nINV-002\n" });
    expect(res.warnings).toEqual([]);
    expect(buildSegments(res.units).map((s) => [s.locator, s.text])).toEqual([
      ["row 1", "invoice_id"],
      ["row 2", "INV-001"],
      ["row 3", "INV-002"],
    ]);
  });

  it("rejects a CSV with broken quoting", async () => {
    await expect(extractCsv({ format: "csv", buffer: Buffer.alloc(0), text: text("invalid/malformed.csv") })).rejects.toBeInstanceOf(RejectionError);
  });
});

describe("text extractor and chunking", () => {
  it("groups lines into 40-line segments with exact line numbers", async () => {
    const source = Array.from({ length: 85 }, (_, i) => `line text ${i + 1}`).join("\n");
    const res = await extractText({ format: "txt", buffer: Buffer.alloc(0), text: source });
    expect(buildSegments(res.units).map((s) => s.locator)).toEqual(["lines 1–40", "lines 41–80", "lines 81–85"]);
  });

  it("chunks the large policy into ~2,000-char chunks that keep their locators", async () => {
    const res = await extractText({ format: "txt", buffer: Buffer.alloc(0), text: text("valid/07-large-lending-policy.txt") });
    const chunks = buildChunks(res.units);
    expect(chunks.length).toBeGreaterThan(250);
    expect(Math.max(...chunks.map((c) => c.text.length))).toBeLessThanOrEqual(2000);
    const clause = chunks.find((c) => c.text.includes("Clause 2350-A"))!;
    expect(clause.locatorStart).toMatch(/^line \d+$/);
    expect(formatLocatorRange(clause.locatorStart, clause.locatorEnd)).toMatch(/^lines \d+–\d+$/);
  });

  it("selects the clause on unsecured exposure within the budget and flags truncation", async () => {
    const res = await extractText({ format: "txt", buffer: Buffer.alloc(0), text: text("valid/07-large-lending-policy.txt") });
    const chunks = buildChunks(res.units);
    const ctx = selectContext("What are the unsecured exposure limits for bakery borrowers?", chunks, 12_000);
    expect(ctx.truncated).toBe(true);
    expect(ctx.charsUsed).toBeLessThanOrEqual(12_000);
    expect(ctx.sections[0]!.locator).toMatch(/^lines 1–/); // first chunk always kept
    expect(ctx.sections.some((s) => s.text.includes("Clause 2350-A. Maximum unsecured exposure"))).toBe(true);
  });

  it("keeps within the budget even when the first chunk alone is larger", () => {
    const text = Array.from({ length: 100 }, (_, i) => `line number ${i + 1} with some text`).join("\n");
    const chunks = [
      { seq: 0, locatorStart: "line 1", locatorEnd: "line 100", text },
      { seq: 1, locatorStart: "line 101", locatorEnd: "line 101", text: "tail" },
    ];
    const ctx = selectContext("anything", chunks, 1000);
    expect(ctx.charsUsed).toBeLessThanOrEqual(1000);
    expect(ctx.truncated).toBe(true);
    expect(ctx.sections[0]!.text.endsWith("text")).toBe(true); // cut at a line break
    const kept = ctx.sections[0]!.text.split("\n").length;
    expect(ctx.sections[0]!.locator).toBe(`lines 1–${kept}`);
  });

  it("sends small documents whole", () => {
    const ctx = selectContext("anything", [{ seq: 0, locatorStart: "line 1", locatorEnd: "line 3", text: "a\nb\nc" }], 12_000);
    expect(ctx).toMatchObject({ truncated: false, chunksUsed: 1, chunksTotal: 1 });
  });
});

describe("image extractor (OCR engine injected)", () => {
  const engine = (impl: OcrEngine["recognize"]): OcrEngine => ({ recognize: impl, terminate: async () => undefined });

  it("turns OCR lines into ocr-located units", async () => {
    const extract = createImageExtractor(engine(async () => ({ text: "Account holder: X Ltd\n\nTotal: 5\n", confidence: 91 })));
    const res = await extract({ format: "png", buffer: Buffer.alloc(1), text: null });
    expect(res.units).toEqual([
      { locator: "ocr", segmentKey: "ocr", text: "Account holder: X Ltd" },
      { locator: "ocr", segmentKey: "ocr", text: "Total: 5" },
    ]);
  });

  it.each([
    ["blank image", async () => ({ text: "  \n", confidence: 0 }), "NO_TEXT"],
    ["low confidence", async () => ({ text: "some noisy words here", confidence: 12 }), "NO_TEXT"],
    ["language data unavailable", async () => Promise.reject(new OcrUnavailableError("network")), "UNREADABLE"],
    ["timeout", async () => Promise.reject(new OcrTimeoutError("slow")), "UNREADABLE"],
  ] as const)("%s -> %s", async (_name, impl, code) => {
    const extract = createImageExtractor(engine(impl));
    await expect(extract({ format: "png", buffer: Buffer.alloc(1), text: null })).rejects.toMatchObject({ code });
  });
});
