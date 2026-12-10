import { describe, expect, it } from "vitest";
import request from "supertest";
import { AnalysisResultSchema, type SourceRef } from "@docbench/shared";
import { interpretedKind } from "../src/analysis/pipeline.js";
import { MockProvider } from "../src/analysis/providers/mock.js";
import type { CallOptions, CrossDocumentInput, CrossDocumentOutput, PerDocumentInput } from "../src/analysis/providers/types.js";
import { mapSettled } from "../src/lib/concurrency.js";
import { AppError } from "../src/lib/errors.js";
import { buildTestApp, offlineOcr, samplePath, type TestApp } from "./helpers.js";

const src = (documentId: string): SourceRef => ({ documentId, documentName: `${documentId}.txt`, locator: "line 1", quote: "q", verified: true });

describe("finding kind", () => {
  it("treats cross-document findings and discrepancies, risks and insights as interpretations", () => {
    expect(interpretedKind("missing", [src("a"), src("b")])).toBe("ai_interpretation");
    expect(interpretedKind("discrepancy", [src("a")])).toBe("ai_interpretation");
    expect(interpretedKind("risk", [src("a")])).toBe("ai_interpretation");
    expect(interpretedKind("insight", [src("a")])).toBe("ai_interpretation");
  });

  it("leaves a single document's stated fact to the provider", () => {
    expect(interpretedKind("missing", [src("a"), src("a")])).toBeNull();
    expect(interpretedKind("match", [src("a")])).toBeNull();
  });
});

describe("documents deleted while an analysis runs", () => {
  it("still stores and returns the completed analysis", async () => {
    let onCross: () => void = () => undefined;
    class DeletingProvider extends MockProvider {
      override async analyseAcrossDocuments(input: Parameters<MockProvider["analyseAcrossDocuments"]>[0]) {
        onCross();
        return super.analyseAcrossDocuments(input);
      }
    }
    const t = buildTestApp({ provider: new DeletingProvider(), ocr: offlineOcr });
    try {
      const up = await request(t.app)
        .post("/api/documents")
        .attach("files", samplePath("valid/01-loan-application-form.pdf"))
        .attach("files", samplePath("valid/02-trade-licence.txt"));
      const [form, licence] = (up.body.accepted as Array<{ id: string }>).map((d) => d.id);
      onCross = () => void t.db.prepare("DELETE FROM documents WHERE id = ?").run(licence!);
      const res = await request(t.app).post("/api/analyses").send({ instruction: "Identify inconsistencies", documentIds: [form, licence] });
      expect(res.status).toBe(201);
      const again = await request(t.app).get(`/api/analyses/${res.body.id as string}`);
      expect(again.status).toBe(200);
      expect(again.body.documents).toHaveLength(2);
    } finally {
      await t.close();
    }
  });
});

describe("bounded per-document concurrency", () => {
  it("runs at most `limit` calls at once and keeps every result in order", async () => {
    let inFlight = 0;
    let peak = 0;
    const results = await mapSettled([1, 2, 3, 4, 5, 6, 7], 3, async (n) => {
      inFlight++;
      peak = Math.max(peak, inFlight);
      await new Promise((r) => setTimeout(r, 5));
      inFlight--;
      if (n === 4) throw new Error("boom");
      return n * 10;
    });
    expect(peak).toBe(3);
    expect(results.map((r) => (r.status === "fulfilled" ? r.value : "x"))).toEqual([10, 20, 30, "x", 50, 60, 70]);
  });
});

describe("provider failures and the analysis deadline", () => {
  const upload = async (t: TestApp): Promise<string[]> => {
    const up = await request(t.app)
      .post("/api/documents")
      .attach("files", samplePath("valid/01-loan-application-form.pdf"))
      .attach("files", samplePath("valid/02-trade-licence.txt"));
    return (up.body.accepted as Array<{ id: string }>).map((d) => d.id);
  };

  class FlakyProvider extends MockProvider {
    constructor(private readonly failFor: (name: string) => boolean) {
      super();
    }
    override async analyseDocument(input: PerDocumentInput, options?: CallOptions) {
      if (this.failFor(input.document.name)) throw new AppError("AI_INVALID_OUTPUT", "The AI model returned unusable output.");
      return super.analyseDocument(input, options);
    }
  }

  it("keeps going when one document fails, with a warning and no facts for it", async () => {
    const t = buildTestApp({ provider: new FlakyProvider((n) => n.endsWith(".txt")), ocr: offlineOcr });
    try {
      const res = await request(t.app).post("/api/analyses").send({ instruction: "Identify inconsistencies", documentIds: await upload(t) });
      expect(res.status).toBe(201);
      const result = AnalysisResultSchema.parse(res.body);
      expect(result.warnings.some((w) => w.startsWith("02-trade-licence.txt: could not be analysed"))).toBe(true);
      expect(result.perDocument.find((p) => p.documentName === "02-trade-licence.txt")!.facts).toEqual([]);
      expect(result.perDocument.find((p) => p.documentName === "01-loan-application-form.pdf")!.facts.length).toBeGreaterThan(5);
    } finally {
      await t.close();
    }
  });

  it("fails with an AI error when every document fails", async () => {
    const t = buildTestApp({ provider: new FlakyProvider(() => true), ocr: offlineOcr });
    try {
      const res = await request(t.app).post("/api/analyses").send({ instruction: "Identify inconsistencies", documentIds: await upload(t) });
      expect(res.status).toBe(502);
      expect(res.body.error.code).toBe("AI_INVALID_OUTPUT");
    } finally {
      await t.close();
    }
  });

  it("stops at the overall deadline", async () => {
    class SlowProvider extends MockProvider {
      override analyseDocument(_input: PerDocumentInput, options?: CallOptions): Promise<never> {
        return new Promise((_resolve, reject) => options?.signal?.addEventListener("abort", () => reject(options.signal!.reason)));
      }
    }
    const t = buildTestApp({ provider: new SlowProvider(), ocr: offlineOcr, config: { analysisTimeoutMs: 50 } });
    try {
      const res = await request(t.app).post("/api/analyses").send({ instruction: "Identify inconsistencies", documentIds: await upload(t) });
      expect(res.status).toBe(502);
      expect(res.body.error).toMatchObject({ code: "AI_PROVIDER_ERROR", message: expect.stringContaining("did not finish") });
    } finally {
      await t.close();
    }
  });
});

describe("unsourced comparison cells and missing items", () => {
  it("backs a quoteless cell with the document's fact or drops its value, and cites the attachment list for a missing item", async () => {
    class SparseProvider extends MockProvider {
      override async analyseAcrossDocuments(input: CrossDocumentInput): Promise<CrossDocumentOutput> {
        const [form, licence] = input.documents;
        return {
          summary: "Sparse.",
          findings: [{ category: "missing", severity: "high", kind: "extracted_fact", title: "Missing: GST certificate", detail: "Not provided.", confidence: 0.9, sources: [] }],
          comparison: [
            {
              field: "licence_number", label: "Licence number", status: "mismatch", note: null,
              cells: [
                { documentId: form!.id, value: "TL-2024-55812", quote: null, locator: null },
                { documentId: licence!.id, value: "TL-2024-55821", quote: null, locator: null },
              ],
            },
            { field: "made_up_field", label: "Made up", status: "single_source", note: null, cells: [{ documentId: form!.id, value: "42", quote: null, locator: null }] },
          ],
          missing: [{ item: "GST certificate", reason: "Listed but not uploaded.", expectedIn: null, sources: [] }],
        };
      }
    }
    const t = buildTestApp({ provider: new SparseProvider(), ocr: offlineOcr });
    try {
      const up = await request(t.app)
        .post("/api/documents")
        .attach("files", samplePath("valid/01-loan-application-form.pdf"))
        .attach("files", samplePath("valid/02-trade-licence.txt"));
      const ids = (up.body.accepted as Array<{ id: string }>).map((d) => d.id);
      const res = await request(t.app).post("/api/analyses").send({ instruction: "Identify inconsistencies", documentIds: ids });
      expect(res.status).toBe(201);
      const result = AnalysisResultSchema.parse(res.body);
      const licence = result.comparison.find((r) => r.field === "licence_number")!;
      for (const cell of licence.cells) {
        expect(cell.value).not.toBeNull();
        expect(cell.source?.verified).toBe(true);
      }
      const madeUp = result.comparison.find((r) => r.field === "made_up_field")!;
      expect(madeUp.cells.every((c) => c.value === null && c.source === null)).toBe(true);
      const gst = result.missing.find((m) => m.item === "GST certificate")!;
      expect(gst.sources[0]).toMatchObject({ documentName: "01-loan-application-form.pdf", verified: true });
      expect(gst.sources[0]!.quote).toMatch(/GST certificate/);
      expect(result.findings.find((f) => f.title === "Missing: GST certificate")!.sources).toHaveLength(1);
    } finally {
      await t.close();
    }
  });
});
