import { crossCheck } from "./mock/crossCheck.js";
import { extractDocumentFacts } from "./mock/extractFacts.js";
import type { CrossDocumentInput, CrossDocumentOutput, LlmProvider, PerDocumentInput, PerDocumentOutput } from "./types.js";

/**
 * Deterministic, offline analyst. It follows the same two-pass contract as the LLM:
 * facts per document from the selected sections, then a cross-document pass over facts only.
 */
export class MockProvider implements LlmProvider {
  readonly name = "mock" as const;
  readonly model = "mock-rules-v1";

  async analyseDocument(input: PerDocumentInput): Promise<PerDocumentOutput> {
    return extractDocumentFacts(input);
  }

  async analyseAcrossDocuments(input: CrossDocumentInput): Promise<CrossDocumentOutput> {
    return crossCheck(input);
  }
}
