import { normalizeText } from "../lib/normalize.js";
import { crossCheck } from "./providers/mock/crossCheck.js";
import { canonicalField, fieldsMentioned, knownField, missingKey } from "./providers/mock/fields.js";
import type { CrossDocumentInput, CrossDocumentOutput, RawFinding, RawMissing, RawSource } from "./providers/types.js";

const sourceKey = (s: RawSource): string => `${s.documentId}|${normalizeText(s.quote)}`;

/** Model findings of these categories are replaced when a rule finding covers the same thing. */
const REPLACEABLE = new Set<RawFinding["category"]>(["discrepancy", "risk", "missing"]);

/** Different things that a model sometimes compares as if they were one (e.g. home vs business address). */
const NEVER_COMPARED: Array<[string, string]> = [["registered_address", "residential_address"]];

/** "GST certificate not received", "Missing bank statement", "Unsigned application form". */
const MISSING_WORDING = /\bmissing\b|\bnot (?:yet )?(?:received|provided|submitted|attached|uploaded|included|signed|available)\b|\babsent\b|\boutstanding (?:document|item)s?\b|\bpending\b|\bunsigned\b/i;
const isAboutSomethingMissing = (title: string): boolean => MISSING_WORDING.test(title) && !/\bmismatch|differ|contradict|inconsisten/i.test(title);
/** What a missing-item title is about: "GST certificate not received" -> "GST certificate". */
const missingSubject = (title: string): string =>
  title.replace(/^missing\s*[:-]?\s*/i, "").replace(MISSING_WORDING, " ").replace(/\s+/g, " ").trim() || title;
/** "Unsigned application form" is about the signature; otherwise about the subject of the title. */
const missingTopic = (title: string): string => (missingKey(title) === "signature" ? "signature" : missingKey(missingSubject(title)));

/**
 * Map the model's field names onto the canonical ones the rules understand. The label as written
 * in the document (the fact's label, or the "Label:" its quote starts with) wins when it names a
 * known field: models sometimes file "Account holder: <company>" under applicant_name, and the
 * rules must not compare a company with a person.
 */
function canonicalise(input: CrossDocumentInput): CrossDocumentInput {
  return {
    ...input,
    documents: input.documents.map((d) => ({
      ...d,
      facts: d.facts.map((f) => {
        const quoted = /^\s*(?:[-*•]\s*)?([A-Za-z][A-Za-z0-9 ()/&.'-]{0,60}?)\s*:/.exec(f.quote)?.[1] ?? "";
        let field =
          (f.field !== "document_type" ? (knownField(f.label) ?? knownField(quoted)) : null) ?? canonicalField(f.field.replace(/_/g, " "));
        if (field === "notable_debit" && /\bemi\b|loan/i.test(f.value)) field = "loan_repayment";
        return { ...f, field };
      }),
    })),
  };
}

/**
 * Safety net for LLM providers: run the deterministic checks over the same per-document facts and
 * merge them with the model's output so that each issue is reported once.
 *
 * A rule finding covers a model finding when both are about the same canonical field (or the same
 * missing item) and involve the same documents. The rule finding is kept in that case, because its
 * numbers come from like-for-like periods and verified quotes; the model's version is dropped, so
 * two findings never state different figures for the same field. Rule findings the model did not
 * report are added. Comparison rows and missing items are merged the same way.
 */
export function withRuleChecks(input: CrossDocumentInput, llm: CrossDocumentOutput): CrossDocumentOutput {
  const canonical = canonicalise(input);
  const rules = crossCheck(canonical);

  // which canonical field each quoted fact belongs to, per document
  const factIndex = new Map<string, Array<{ quote: string; field: string }>>();
  for (const d of canonical.documents) {
    factIndex.set(d.id, d.facts.map((f) => ({ quote: normalizeText(f.quote), field: f.field })));
  }
  const fieldsOfSource = (s: RawSource): string[] => {
    const q = normalizeText(s.quote);
    if (q.length < 2) return [];
    return (factIndex.get(s.documentId) ?? [])
      .filter((f) => f.quote === q || (q.length >= 6 && f.quote.includes(q)) || (f.quote.length >= 6 && q.includes(f.quote)))
      .map((f) => f.field);
  };
  const topicsOf = (f: RawFinding): Set<string> => {
    const topics = new Set<string>([...f.sources.flatMap(fieldsOfSource), ...fieldsMentioned(f.title)]);
    if (f.category === "missing" || isAboutSomethingMissing(f.title)) topics.add(`missing:${missingTopic(f.title)}`);
    return topics;
  };
  // only documents of this analysis count: a model may cite ids that do not exist (dropped later)
  const docsOf = (f: { sources: RawSource[] }): Set<string> =>
    new Set(f.sources.map((s) => s.documentId).filter((id) => factIndex.has(id)));

  // a "discrepancy" between two different fields (registered vs residential address) is not one
  const comparesDifferentThings = (f: RawFinding): boolean => {
    if (f.category !== "discrepancy") return false;
    const fields = new Set([...f.sources.flatMap(fieldsOfSource), ...fieldsMentioned(f.title)]);
    return NEVER_COMPARED.some(([a, b]) => fields.has(a) && fields.has(b));
  };
  // something absent is a missing item, whatever category the model gave it
  const llmFindings = llm.findings
    .filter((f) => !comparesDifferentThings(f))
    .map((f): RawFinding => (f.category !== "missing" && f.category !== "insight" && isAboutSomethingMissing(f.title) ? { ...f, category: "missing" } : f));

  const llmInfo = llmFindings.map((f) => ({ f, topics: topicsOf(f), docs: docsOf(f) }));
  const covers = (rule: RawFinding, i: (typeof llmInfo)[number]): boolean => {
    if (!rule.topic || !REPLACEABLE.has(i.f.category) || !i.topics.has(rule.topic)) return false;
    if (rule.topic.startsWith("missing:")) return true;
    const ruleDocs = docsOf(rule);
    const shared = [...ruleDocs].filter((d) => i.docs.has(d)).length;
    return shared >= Math.min(2, ruleDocs.size, i.docs.size);
  };

  // legacy coverage for untagged rule findings: the model already cites the same quotes
  const llmSources = llmFindings.map((f) => new Set(f.sources.map(sourceKey)));
  const citedByModel = (sources: RawSource[]): boolean => {
    const keys = sources.map(sourceKey);
    const needed = Math.min(2, keys.length);
    return llmSources.some((set) => keys.filter((k) => set.has(k)).length >= needed);
  };

  const replacement = new Map<number, RawFinding>(); // index of the first covered model finding -> rule finding
  const dropped = new Set<number>();
  const extra: RawFinding[] = [];
  for (const rule of rules.findings) {
    if (rule.topic) {
      const covered = llmInfo.map((info, i) => (covers(rule, info) && !dropped.has(i) ? i : -1)).filter((i) => i >= 0);
      if (covered.length > 0) {
        covered.forEach((i) => dropped.add(i));
        replacement.set(covered[0]!, rule);
      } else {
        extra.push(rule);
      }
    } else if (rule.category !== "insight" && rule.category !== "match" && !citedByModel(rule.sources)) {
      extra.push(rule);
    }
  }
  const findings: RawFinding[] = [];
  llmFindings.forEach((f, i) => {
    const rule = replacement.get(i);
    if (rule) findings.push(rule);
    else if (!dropped.has(i)) findings.push(f);
  });
  findings.push(...extra);

  // comparison rows: one row per canonical field; the rule row wins. In the model's rows, a cell
  // whose quote belongs to a different field (a residential address in a registered-address row)
  // is emptied, and a row left with one value is single-source.
  const canon = (field: string): string => canonicalField(field.replace(/_/g, " "));
  const ruleFields = new Set(rules.comparison.map((r) => canon(r.field)));
  const llmRows = llm.comparison
    .filter((r) => !ruleFields.has(canon(r.field)))
    .map((r) => {
      const field = canon(r.field);
      const cells = r.cells.map((c) => {
        if (!c.quote) return c;
        const fields = fieldsOfSource({ documentId: c.documentId, locator: c.locator ?? "", quote: c.quote });
        return fields.length > 0 && !fields.includes(field) ? { ...c, value: null, quote: null, locator: null } : c;
      });
      const values = cells.filter((c) => c.value !== null).length;
      return { ...r, cells, status: values <= 1 && r.status !== "single_source" ? ("single_source" as const) : r.status, values };
    })
    .filter((r) => r.values > 0)
    .map(({ values: _values, ...r }) => r);
  const comparison = [...rules.comparison, ...llmRows];

  // missing items: one per item (document type, signature, or words); the rule item wins
  const ruleKeys = new Map<string, RawMissing>(rules.missing.map((m) => [missingKey(m.item), m]));
  const usedRuleKeys = new Set<string>();
  const missing: RawMissing[] = [];
  for (const m of llm.missing) {
    const key = missingKey(m.item);
    const match = [...ruleKeys.keys()].find((k) => k === key || (k.length > 3 && key.includes(k)) || (key.length > 3 && k.includes(key)));
    if (match === undefined) missing.push(m);
    else if (!usedRuleKeys.has(match)) {
      usedRuleKeys.add(match);
      missing.push(ruleKeys.get(match)!);
    }
  }
  for (const [key, m] of ruleKeys) if (!usedRuleKeys.has(key)) missing.push(m);

  return {
    summary: extra.length
      ? `${llm.summary} Rule checks added ${extra.length} further finding${extra.length === 1 ? "" : "s"}.`
      : llm.summary,
    findings,
    comparison,
    missing,
  };
}
