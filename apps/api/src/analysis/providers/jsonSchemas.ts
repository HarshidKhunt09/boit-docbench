import { COMPARISON_STATUSES, FINDING_CATEGORIES, FINDING_KINDS, SEVERITIES } from "@docbench/shared";

/* Hand-written JSON Schemas for OpenAI strict structured output:
   every property is required and additionalProperties is false; nullables use type unions. */

const str = { type: "string" } as const;
const nullableStr = { type: ["string", "null"] } as const;

const object = (properties: Record<string, unknown>) => ({
  type: "object",
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});

const source = object({ documentId: str, locator: str, quote: str });

export const PER_DOCUMENT_JSON_SCHEMA = object({
  summary: str,
  facts: {
    type: "array",
    items: object({ field: str, label: str, value: str, quote: str, locator: str, period: nullableStr }),
  },
});

export const CROSS_DOCUMENT_JSON_SCHEMA = object({
  summary: str,
  findings: {
    type: "array",
    items: object({
      category: { type: "string", enum: [...FINDING_CATEGORIES] },
      severity: { type: "string", enum: [...SEVERITIES] },
      kind: { type: "string", enum: [...FINDING_KINDS] },
      title: str,
      detail: str,
      confidence: { type: "number" },
      sources: { type: "array", items: source },
    }),
  },
  comparison: {
    type: "array",
    items: object({
      field: str,
      label: str,
      status: { type: "string", enum: [...COMPARISON_STATUSES] },
      cells: {
        type: "array",
        items: object({ documentId: str, value: nullableStr, quote: nullableStr, locator: nullableStr }),
      },
      note: nullableStr,
    }),
  },
  missing: {
    type: "array",
    items: object({ item: str, reason: str, expectedIn: nullableStr, sources: { type: "array", items: source } }),
  },
});
