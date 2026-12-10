import OpenAI from "openai";
import type { z } from "zod";
import { AppError } from "../../lib/errors.js";
import { logger } from "../../lib/logger.js";
import {
  buildCrossDocumentUserPrompt,
  buildPerDocumentUserPrompt,
  CROSS_DOCUMENT_SYSTEM_PROMPT,
  PER_DOCUMENT_SYSTEM_PROMPT,
} from "../prompts.js";
import { CROSS_DOCUMENT_JSON_SCHEMA, PER_DOCUMENT_JSON_SCHEMA } from "./jsonSchemas.js";
import {
  CrossDocumentOutputSchema,
  PerDocumentOutputSchema,
  type CallOptions,
  type CrossDocumentInput,
  type CrossDocumentOutput,
  type LlmProvider,
  type PerDocumentInput,
  type PerDocumentOutput,
} from "./types.js";

/** The slice of the OpenAI client we use; lets tests inject a fake. */
export interface ChatCompletionsClient {
  create(
    params: {
      model: string;
      temperature: number;
      messages: Array<{ role: "system" | "user"; content: string }>;
      response_format: { type: "json_schema"; json_schema: { name: string; strict: true; schema: Record<string, unknown> } };
    },
    options?: { signal?: AbortSignal },
  ): Promise<{ choices: Array<{ message: { content: string | null; refusal?: string | null } }> }>;
}

/** SDK retries are off: the provider retries once itself, so one call never turns into four. */
export function createOpenAiClient(apiKey: string, timeoutMs: number): ChatCompletionsClient {
  const client = new OpenAI({ apiKey, timeout: timeoutMs, maxRetries: 0 });
  return { create: (params, options) => client.chat.completions.create(params, { signal: options?.signal }) };
}

/** Timeouts, dropped connections, rate limits and server errors are worth one more try. */
function isTransient(err: unknown): boolean {
  if (err instanceof OpenAI.APIUserAbortError) return false;
  if (err instanceof OpenAI.APIConnectionError) return true; // includes APIConnectionTimeoutError
  if (err instanceof OpenAI.APIError) {
    const status = err.status ?? 0;
    return status === 408 || status === 409 || status === 429 || status >= 500;
  }
  return false;
}

class InvalidOutput extends Error {}

export class OpenAiProvider implements LlmProvider {
  readonly name = "openai" as const;

  constructor(
    private readonly client: ChatCompletionsClient,
    readonly model: string,
  ) {}

  analyseDocument(input: PerDocumentInput, options: CallOptions = {}): Promise<PerDocumentOutput> {
    return this.complete(
      "per_document_facts",
      PER_DOCUMENT_JSON_SCHEMA,
      PerDocumentOutputSchema,
      PER_DOCUMENT_SYSTEM_PROMPT,
      buildPerDocumentUserPrompt(input),
      options.signal,
    );
  }

  analyseAcrossDocuments(input: CrossDocumentInput, options: CallOptions = {}): Promise<CrossDocumentOutput> {
    return this.complete(
      "cross_document_analysis",
      CROSS_DOCUMENT_JSON_SCHEMA,
      CrossDocumentOutputSchema,
      CROSS_DOCUMENT_SYSTEM_PROMPT,
      buildCrossDocumentUserPrompt(input),
      options.signal,
    );
  }

  /**
   * At most two calls: the second only when the first returned output that does not parse or fails
   * schema validation, or failed with a transient error (timeout, connection, 429, 5xx).
   */
  private async complete<T>(
    name: string,
    jsonSchema: Record<string, unknown>,
    schema: z.ZodType<T>,
    system: string,
    user: string,
    signal: AbortSignal | undefined,
  ): Promise<T> {
    let lastProblem = "";
    for (let attempt = 1; attempt <= 2; attempt++) {
      let content: string | null;
      try {
        const res = await this.client.create(
          {
            model: this.model,
            temperature: 0,
            messages: [
              { role: "system", content: system },
              { role: "user", content: user },
            ],
            response_format: { type: "json_schema", json_schema: { name, strict: true, schema: jsonSchema } },
          },
          { signal },
        );
        const message = res.choices[0]?.message;
        if (message?.refusal) throw new AppError("AI_PROVIDER_ERROR", "The AI model declined to analyse these documents.");
        content = message?.content ?? null;
      } catch (err) {
        if (err instanceof AppError) throw err;
        if (attempt === 1 && !signal?.aborted && isTransient(err)) {
          logger.warn("AI provider call failed, retrying once", { step: name, error: err instanceof Error ? err.message : String(err) });
          continue;
        }
        throw providerError(err);
      }
      try {
        if (!content) throw new InvalidOutput("empty response");
        let json: unknown;
        try {
          json = JSON.parse(content);
        } catch {
          throw new InvalidOutput("response is not JSON");
        }
        const parsed = schema.safeParse(json);
        if (!parsed.success) throw new InvalidOutput(parsed.error.issues[0]?.message ?? "schema mismatch");
        return parsed.data;
      } catch (err) {
        if (!(err instanceof InvalidOutput)) throw err;
        lastProblem = err.message;
        logger.warn("invalid AI output", { step: name, attempt, problem: lastProblem });
      }
    }
    throw new AppError("AI_INVALID_OUTPUT", "The AI model returned output that did not match the expected structure, twice.", {
      details: { step: name, problem: lastProblem },
    });
  }
}

function providerError(err: unknown): AppError {
  if (err instanceof OpenAI.APIConnectionTimeoutError) {
    return new AppError("AI_PROVIDER_ERROR", "The AI provider timed out. Try again, or analyse fewer documents.", { cause: err });
  }
  if (err instanceof OpenAI.APIError) {
    const status = err.status;
    const hint =
      status === 401 ? "the API key was rejected"
      : status === 429 ? "rate limit or quota exceeded"
      : status ? `status ${status}`
      : "connection failed";
    return new AppError("AI_PROVIDER_ERROR", `The AI provider request failed (${hint}).`, { cause: err });
  }
  return new AppError("AI_PROVIDER_ERROR", "The AI provider request failed.", { cause: err });
}
