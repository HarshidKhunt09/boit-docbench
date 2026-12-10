import type { AppConfig } from "../../config.js";
import { MockProvider } from "./mock.js";
import { createOpenAiClient, OpenAiProvider } from "./openai.js";
import type { LlmProvider } from "./types.js";

/** OpenAI when a key is configured, otherwise the deterministic mock. */
export function createProvider(config: AppConfig): LlmProvider {
  if (config.openaiApiKey) {
    return new OpenAiProvider(createOpenAiClient(config.openaiApiKey, config.aiTimeoutMs), config.openaiModel);
  }
  return new MockProvider();
}

export type { LlmProvider } from "./types.js";
