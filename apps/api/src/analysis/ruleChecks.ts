import { normalizeText } from "../lib/normalize.js";
import { crossCheck } from "./providers/mock/crossCheck.js";
import { canonicalField } from "./providers/mock/fields.js";
import type { CrossDocumentInput, CrossDocumentOutput, RawSource } from "./providers/types.js";

const sourceKey = (s: RawSource): string => `${s.documentId}|${normalizeText(s.quote)}`;
const itemKey = (s: string): string => normalizeText(s).replace(/[^a-z0-9 ]/g, "");

/**
 * Safety net for LLM providers: run the deterministic checks over the same per-document facts
 * and add any finding, comparison row or missing item the model did not report.
 * A rule finding is considered covered when an LLM finding already cites the same quotes.
 */
export function withRuleChecks(input: CrossDocumentInput, llm: CrossDocumentOutput): CrossDocumentOutput {
  // map the model's field names onto the canonical ones the rules understand
  const canonical: CrossDocumentInput = {
    ...input,
    documents: input.documents.map((d) => ({
      ...d,
      facts: d.facts.map((f) => {
        let field = canonicalField(f.field.replace(/_/g, " "));
        if (field === "notable_debit" && /\bemi\b|loan/i.test(f.value)) field = "loan_repayment";
        return { ...f, field };
      }),
    })),
  };
  const rules = crossCheck(canonical);
  const llmSources = llm.findings.map((f) => new Set(f.sources.map(sourceKey)));
  const covered = (sources: RawSource[]): boolean => {
    const keys = sources.map(sourceKey);
    const needed = Math.min(2, keys.length);
    return llmSources.some((set) => keys.filter((k) => set.has(k)).length >= needed);
  };
  const extraFindings = rules.findings
    .filter((f) => f.category !== "insight" && f.category !== "match" && !covered(f.sources))
    .map((f) => ({ ...f, detail: `${f.detail} (Added by the deterministic rule check.)` }));

  const llmFields = new Set(llm.comparison.map((r) => r.field));
  const llmItems = llm.missing.map((m) => itemKey(m.item));
  const extraMissing = rules.missing.filter((m) => {
    const k = itemKey(m.item);
    return !llmItems.some((x) => x.includes(k) || k.includes(x));
  });

  return {
    summary: extraFindings.length
      ? `${llm.summary} Rule checks added ${extraFindings.length} further finding${extraFindings.length === 1 ? "" : "s"}.`
      : llm.summary,
    findings: [...llm.findings, ...extraFindings],
    comparison: [...llm.comparison, ...rules.comparison.filter((r) => !llmFields.has(r.field))],
    missing: [...llm.missing, ...extraMissing],
  };
}
