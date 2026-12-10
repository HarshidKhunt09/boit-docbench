import { describe, expect, it } from "vitest";
import request from "supertest";
import type { SourceRef } from "@docbench/shared";
import { interpretedKind } from "../src/analysis/pipeline.js";
import { MockProvider } from "../src/analysis/providers/mock.js";
import { buildTestApp, offlineOcr, samplePath } from "./helpers.js";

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
