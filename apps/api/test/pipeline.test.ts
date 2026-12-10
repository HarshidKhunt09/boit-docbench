import { describe, expect, it } from "vitest";
import type { SourceRef } from "@docbench/shared";
import { interpretedKind } from "../src/analysis/pipeline.js";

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
