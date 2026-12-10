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
import type { LlmProvider, RawSource } from "./providers/types.js";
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
}

const INTERPRETED_CATEGORIES = new Set<Finding["category"]>(["discrepancy", "risk", "insight"]);

/**
 * Comparing documents, judging a risk or drawing an insight is always an interpretation, whoever
 * produced it; only a single document's stated fact (e.g. an unsigned declaration) stays a fact.
 */
export function interpretedKind(category: Finding["category"], sources: SourceRef[]): Finding["kind"] | null {
  const documents = new Set(sources.map((s) => s.documentId));
  return documents.size > 1 || INTERPRETED_CATEGORIES.has(category) ? "ai_interpretation" : null;
}

/** load -> select context -> per-document pass (parallel) -> cross-document pass (facts only) -> verify -> persist. */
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
    // 3. per-document pass
    const perDocOutputs = await Promise.all(
      documents.map((d, i) =>
        deps.provider.analyseDocument({
          instruction,
          document: { id: d.id, name: d.originalName, format: d.format },
          sections: contexts[i]!.sections,
          truncated: contexts[i]!.truncated,
        }),
      ),
    );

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
    const llmCross = await deps.provider.analyseAcrossDocuments(crossInput);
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
        label: f.label,
        value: f.value,
        source: verifier.verify({ documentId: d.id, locator: f.locator, quote: f.quote }),
      })),
    }));

    const findings: Finding[] = [];
    let sourceless = 0;
    for (const f of cross.findings) {
      const sources = verifyAll(f.sources);
      if (sources.length === 0) {
        sourceless++;
        continue;
      }
      let kind = interpretedKind(f.category, sources) ?? f.kind;
      if (!sources.some((s) => s.verified)) {
        kind = "ai_interpretation";
        warnings.push(`"${f.title}": no cited quote was found in the source text; shown as an AI interpretation.`);
      }
      findings.push({ id: newId("fnd"), category: f.category, severity: f.severity, kind, title: f.title, detail: f.detail, confidence: f.confidence, sources });
    }
    if (sourceless > 0) warnings.push(`${sourceless} finding(s) without a valid source document were discarded.`);

    const comparison: ComparisonRow[] = cross.comparison.map((row) => {
      const byDoc = new Map(row.cells.map((c) => [c.documentId, c]));
      return {
        field: row.field,
        label: row.label,
        status: row.status,
        note: row.note,
        cells: documents.map((d) => {
          const c = byDoc.get(d.id);
          const value = c?.value ?? null;
          const source =
            c && value !== null && c.quote ? verifier.verify({ documentId: d.id, locator: c.locator ?? "", quote: c.quote }) : null;
          return { documentId: d.id, value, source };
        }),
      };
    });

    const missing: MissingItem[] = cross.missing.map((m) => ({
      item: m.item,
      reason: m.reason,
      expectedIn: m.expectedIn,
      sources: verifyAll(m.sources),
    }));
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
