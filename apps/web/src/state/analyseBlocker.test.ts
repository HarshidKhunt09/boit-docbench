import { describe, expect, it } from "vitest";
import { LIMITS } from "@docbench/shared";
import { analyseBlocker, type BlockerInput } from "./analyseBlocker";

const ready: BlockerInput = {
  running: false,
  documentCount: 3,
  uploadCount: 0,
  selectedCount: 2,
  instruction: "Compare all documents",
};

describe("analyseBlocker", () => {
  it("allows a run when everything is in place", () => {
    expect(analyseBlocker(ready)).toBeNull();
  });

  it("reports the first blocking reason, without a trailing period", () => {
    const cases: [Partial<BlockerInput>, string][] = [
      [{ running: true }, "Analysis in progress"],
      [{ documentCount: 0 }, "Add at least one document"],
      [{ uploadCount: 1 }, "Wait for uploads to finish"],
      [{ selectedCount: 0 }, "Select at least one document"],
      [{ selectedCount: LIMITS.maxDocumentsPerAnalysis + 1 }, `Select at most ${LIMITS.maxDocumentsPerAnalysis} documents`],
      [{ instruction: "" }, `Write at least ${LIMITS.instructionMin} characters`],
      [{ instruction: "  ab  " }, `Write at least ${LIMITS.instructionMin} characters`],
    ];
    for (const [patch, message] of cases) {
      const got = analyseBlocker({ ...ready, ...patch });
      expect(got).toBe(message);
      expect(got?.endsWith(".")).toBe(false);
    }
  });

  it("flags an instruction over the limit", () => {
    expect(analyseBlocker({ ...ready, instruction: "x".repeat(LIMITS.instructionMax + 1) })).toMatch(/^Keep it under/);
  });
});
