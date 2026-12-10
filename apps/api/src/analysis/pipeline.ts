import {
  AnalysisResultSchema,
  type AnalysisResult,
  type ComparisonRow,
  type CreateAnalysisRequest,
  type DocumentSummary,
  type Finding,
  type MissingItem,
  type PerDocumentResult,
  type SourceRef,
} from "@docbench/shared";
import type { AnalysisRepo, DocumentRepo } from "../db/repositories.js";
import { AppError } from "../lib/errors.js";
import { newId } from "../lib/ids.js";
import { mapSettled } from "../lib/concurrency.js";
import { logger } from "../lib/logger.js";
import { formatIndian, normalizeText, parseAmount } from "../lib/normalize.js";
import { toSentenceCase } from "../lib/text.js";
import { canonicalField, missingKey } from "./providers/mock/fields.js";
import type { CrossDocumentOutput, LlmProvider, RawFact, RawSource } from "./providers/types.js";
import type { PerDocumentOutput } from "./providers/types.js";
import { withPeriod } from "./periods.js";
import { withRuleChecks } from "./ruleChecks.js";
import { selectContext } from "./selectContext.js";
import { CitationVerifier } from "./verifyCitations.js";

export interface PipelineDeps {
  documents: DocumentRepo;
  analyses: AnalysisRepo;
  provider: LlmProvider;
  maxDocChars: number;
  /** Deadline for the whole analysis (all model calls), in milliseconds. */
  analysisTimeoutMs: number;
  /** Per-document model calls running at the same time. */
  concurrency: number;
}

const deadlineError = (ms: number): AppError =>
  new AppError("AI_PROVIDER_ERROR", `The analysis did not finish within ${Math.round(ms / 1000)} seconds. Try fewer or shorter documents.`);

const reasonOf = (err: unknown): string =>
  err instanceof AppError ? err.message : err instanceof Error && err.message ? err.message : "unknown error";

/** Comparison rows whose values are rupee amounts. */
const CURRENCY_FIELDS = new Set([
  "annual_revenue", "net_profit", "total_debt", "cash_and_equivalents", "loan_amount", "existing_loans",
  "unsecured_exposure_limit", "opening_balance", "closing_balance", "total_credits", "total_debits", "average_balance",
]);

const INTERPRETED_CATEGORIES = new Set<Finding["category"]>(["discrepancy", "risk", "insight"]);

/**
 * Comparing documents, judging a risk or drawing an insight is always an interpretation, whoever
 * produced it; only a single document's stated fact (e.g. an unsigned declaration) stays a fact.
 */
export function interpretedKind(category: Finding["category"], sources: SourceRef[]): Finding["kind"] | null {
  const documents = new Set(sources.map((s) => s.documentId));
  return documents.size > 1 || INTERPRETED_CATEGORIES.has(category) ? "ai_interpretation" : null;
}

/** load -> select context -> per-document pass (bounded parallel) -> cross-document pass (facts only) -> verify -> persist. */
export async function runAnalysis(deps: PipelineDeps, request: CreateAnalysisRequest): Promise<AnalysisResult> {
  const started = Date.now();
  const { instruction } = request;

  // 1. load
  const docs = request.documentIds.map((id) => deps.documents.get(id));
  const unknown = request.documentIds.filter((_, i) => !docs[i]);
  if (unknown.length > 0) {
    throw new AppError("NOT_FOUND", `${unknown.length} selected document(s) no longer exist.`, { details: { missing: unknown } });
  }
  const documents = docs as DocumentSummary[];
  const warnings: string[] = [];

  // 2. context per document
  const contexts = documents.map((d) => {
    const ctx = selectContext(instruction, deps.documents.chunks(d.id), deps.maxDocChars);
    if (ctx.truncated) {
      warnings.push(
        `${d.originalName}: only ${ctx.chunksUsed} of ${ctx.chunksTotal} sections (${ctx.charsUsed.toLocaleString("en")} of ${ctx.charsTotal.toLocaleString("en")} characters) were analysed, chosen by relevance to the instruction.`,
      );
    }
    return ctx;
  });

  const analysisId = newId("ana");
  try {
    // 3. per-document pass: bounded concurrency; one failed document does not fail the analysis
    const signal = AbortSignal.timeout(deps.analysisTimeoutMs);
    const settled = await mapSettled(documents, deps.concurrency, (d, i) =>
      deps.provider.analyseDocument(
        {
          instruction,
          document: { id: d.id, name: d.originalName, format: d.format },
          sections: contexts[i]!.sections,
          truncated: contexts[i]!.truncated,
        },
        { signal },
      ),
    );
    if (signal.aborted) throw deadlineError(deps.analysisTimeoutMs);
    const failures = settled.flatMap((r) => (r.status === "rejected" ? [r.reason as unknown] : []));
    if (failures.length === documents.length) {
      const first = failures[0];
      throw first instanceof AppError ? first : new AppError("AI_PROVIDER_ERROR", "The AI provider could not analyse any document.", { cause: first });
    }
    const perDocOutputs: PerDocumentOutput[] = settled.map((r, i) => {
      if (r.status === "fulfilled") return r.value;
      const name = documents[i]!.originalName;
      logger.warn("per-document analysis failed", { document: documents[i]!.id, error: reasonOf(r.reason) });
      warnings.push(`${name}: could not be analysed (${reasonOf(r.reason)}); it is left out of the cross-document checks.`);
      return { summary: "This document could not be analysed.", facts: [] };
    });

    // verifier over each document's full stored text (used for periods below and step 5)
    const segmentsById = new Map(documents.map((d) => [d.id, deps.documents.segments(d.id)]));
    const verifier = new CitationVerifier(
      documents.map((d) => ({ id: d.id, name: d.originalName, segments: segmentsById.get(d.id) ?? [] })),
    );
    // every fact carries a structured fiscal period, so periods are never mixed up in comparisons
    const perDocRaw: PerDocumentOutput[] = perDocOutputs.map((out, i) => {
      const d = documents[i]!;
      const segments = segmentsById.get(d.id) ?? [];
      return { ...out, facts: out.facts.map((f) => withPeriod(f, d.format === "csv" ? { verifier, documentId: d.id, segments } : null)) };
    });

    // 4. cross-document pass: facts tagged with documentId, no raw text
    const crossInput = {
      instruction,
      documents: documents.map((d, i) => ({
        id: d.id,
        name: d.originalName,
        format: d.format,
        summary: perDocRaw[i]!.summary,
        facts: perDocRaw[i]!.facts,
      })),
    };
    let llmCross: CrossDocumentOutput;
    try {
      llmCross = await deps.provider.analyseAcrossDocuments(crossInput, { signal });
    } catch (err) {
      if (signal.aborted) throw deadlineError(deps.analysisTimeoutMs);
      throw err;
    }
    // the mock already is the rule engine; for LLMs the rules act as a safety net
    const cross = deps.provider.name === "mock" ? llmCross : withRuleChecks(crossInput, llmCross);

    // 5. verify every citation against the stored full text
    let dropped = 0;
    const verifyAll = (sources: RawSource[]): SourceRef[] =>
      sources.filter((s) => (verifier.has(s.documentId) ? true : (dropped++, false))).map((s) => verifier.verify(s));

    const perDocument: PerDocumentResult[] = documents.map((d, i) => ({
      documentId: d.id,
      documentName: d.originalName,
      summary: perDocRaw[i]!.summary,
      truncated: contexts[i]!.truncated,
      facts: perDocRaw[i]!.facts.map((f) => ({
        field: f.field,
        label: toSentenceCase(f.label),
        value: f.value,
        source: verifier.verify({ documentId: d.id, locator: f.locator, quote: f.quote }),
      })),
    }));

    // facts by document and canonical field, to give unsourced cells and missing items a citation
    const canon = (field: string): string => canonicalField(field.replace(/_/g, " "));
    const factsByDoc = new Map(documents.map((d, i) => [d.id, perDocRaw[i]!.facts.map((f) => ({ f, field: canon(f.field) }))]));
    const factSource = (documentId: string, f: RawFact): SourceRef => verifier.verify({ documentId, locator: f.locator, quote: f.quote });

    // the attachment list that names a missing item is the best available citation for it
    const attachmentSources = (item: string): SourceRef[] => {
      const key = missingKey(item);
      const word = item.toLowerCase().split(/\s+/).find((w) => w.length > 2) ?? "";
      for (const d of documents) {
        for (const { f, field } of factsByDoc.get(d.id) ?? []) {
          if (field !== "attachments") continue;
          const listed = f.value.split(/,|;|\band\b/i).map((x) => x.trim()).filter(Boolean);
          if (listed.some((x) => missingKey(x) === key) || (word && f.value.toLowerCase().includes(word))) return [factSource(d.id, f)];
        }
      }
      return [];
    };
    const findings: Finding[] = [];
    let sourceless = 0;
    for (const f of cross.findings) {
      let sources = verifyAll(f.sources);
      if (sources.length === 0 && f.category === "missing") sources = attachmentSources(f.title.replace(/^missing\s*[:-]?\s*/i, ""));
      if (sources.length === 0) {
        sourceless++;
        continue;
      }
      const title = toSentenceCase(f.title);
      let kind = interpretedKind(f.category, sources) ?? f.kind;
      if (!sources.some((s) => s.verified)) {
        kind = "ai_interpretation";
        warnings.push(`"${title}": no cited quote was found in the source text; shown as an AI interpretation.`);
      }
      findings.push({ id: newId("fnd"), category: f.category, severity: f.severity, kind, title, detail: f.detail, confidence: f.confidence, sources });
    }
    if (sourceless > 0) warnings.push(`${sourceless} finding(s) without a valid source document were discarded.`);

    // one row per field: the first row for a canonical field (or the same label) wins
    const seenRows = new Set<string>();
    const uniqueRows = cross.comparison.filter((row) => {
      const keys = [`f:${canon(row.field)}`, `l:${row.label.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()}`];
      if (keys.some((k) => seenRows.has(k))) return false;
      keys.forEach((k) => seenRows.add(k));
      return true;
    });
    const comparison: ComparisonRow[] = uniqueRows.map((row) => {
      const byDoc = new Map(row.cells.map((c) => [c.documentId, c]));
      const field = canon(row.field);
      const currency = CURRENCY_FIELDS.has(canon(row.field.replace(/^company_/, "")));
      // money in one format across cells: "19200000" and "₹1.92 Cr" both read "INR 1,92,00,000"
      const displayValue = (value: string): string => {
        if (!currency || !/\d/.test(value)) return value;
        const n = parseAmount(value);
        return n === null ? value : `INR ${formatIndian(n)}`;
      };
      return {
        field: row.field,
        label: toSentenceCase(row.label),
        status: row.status,
        note: row.note,
        cells: documents.map((d) => {
          const c = byDoc.get(d.id);
          if (!c || c.value === null) return { documentId: d.id, value: null, source: null };
          if (c.quote) {
            return { documentId: d.id, value: displayValue(c.value), source: verifier.verify({ documentId: d.id, locator: c.locator ?? "", quote: c.quote }) };
          }
          // a value without a quote is shown only when a fact of this document backs it
          const candidates = (factsByDoc.get(d.id) ?? []).filter((x) => x.field === field);
          const backing =
            candidates.find((x) => normalizeText(x.f.value) === normalizeText(c.value!)) ?? (candidates.length === 1 ? candidates[0] : undefined);
          return backing
            ? { documentId: d.id, value: displayValue(backing.f.value), source: factSource(d.id, backing.f) }
            : { documentId: d.id, value: null, source: null };
        }),
      };
    });

    const missing: MissingItem[] = cross.missing.map((m) => {
      const sources = verifyAll(m.sources);
      return { item: toSentenceCase(m.item), reason: m.reason, expectedIn: m.expectedIn, sources: sources.length > 0 ? sources : attachmentSources(m.item) };
    });
    if (dropped > 0) warnings.push(`${dropped} citation(s) referenced documents outside this analysis and were removed.`);

    const allSources = [
      ...perDocument.flatMap((p) => p.facts.map((f) => f.source)),
      ...findings.flatMap((f) => f.sources),
      ...missing.flatMap((m) => m.sources),
    ];
    const result: AnalysisResult = AnalysisResultSchema.parse({
      id: analysisId,
      instruction,
      createdAt: new Date().toISOString(),
      provider: deps.provider.name,
      model: deps.provider.model,
      documents: documents.map((d) => ({ id: d.id, name: d.originalName, format: d.format })),
      summary: cross.summary,
      perDocument,
      findings,
      comparison,
      missing,
      warnings,
      stats: {
        durationMs: Date.now() - started,
        documentsAnalysed: documents.length,
        chunksUsed: contexts.reduce((n, c) => n + c.chunksUsed, 0),
        chunksTotal: contexts.reduce((n, c) => n + c.chunksTotal, 0),
        citationsVerified: allSources.filter((s) => s.verified).length,
        citationsTotal: allSources.length,
      },
    });

    // 6. persist
    deps.analyses.saveCompleted(result);
    return result;
  } catch (err) {
    deps.analyses.saveFailed({
      id: analysisId,
      instruction,
      provider: deps.provider.name,
      model: deps.provider.model,
      error: err instanceof AppError ? err.code : "INTERNAL_ERROR",
      durationMs: Date.now() - started,
    });
    throw err;
  }
}
