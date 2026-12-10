import type { AnalysisResult, Finding, FindingCategory, SourceRef } from "@docbench/shared";
import {
  KIND_LABEL,
  SEVERITY_LABEL,
  SEVERITY_ORDER,
  STATUS_LABEL,
  formatDuration,
  providerLabel,
} from "./format";

/** Escape characters that would break a Markdown table cell. */
function cell(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/\|/g, "\\|").replace(/\r?\n/g, " ").trim();
}

function inlineQuote(quote: string): string {
  return quote.replace(/\s+/g, " ").replace(/"/g, "'").trim();
}

export function formatSource(source: SourceRef): string {
  const flag = source.verified ? "" : " _(unverified)_";
  return `${source.documentName} · ${source.locator} · "${inlineQuote(source.quote)}"${flag}`;
}

function sourceLines(sources: readonly SourceRef[], indent = "  "): string[] {
  return sources.map((s) => `${indent}- Source: ${formatSource(s)}`);
}

export function sortFindings(findings: readonly Finding[]): Finding[] {
  return [...findings].sort(
    (a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] || b.confidence - a.confidence,
  );
}

/** Convert an analysis into a self-contained Markdown case note. Pure. */
export function analysisToMarkdown(result: AnalysisResult): string {
  const out: string[] = [];
  const { stats } = result;

  out.push("# DocBench analysis", "");
  out.push(`**Instruction:** ${result.instruction.trim()}`, "");
  out.push(`- Run: ${result.createdAt} · ${providerLabel(result.provider)} · ${formatDuration(stats.durationMs)}`);
  out.push(`- Documents (${result.documents.length}): ${result.documents.map((d) => d.name).join(", ")}`);
  out.push(`- Citations verified: ${stats.citationsVerified} of ${stats.citationsTotal}`);
  out.push("");

  out.push("## Summary", "", "_AI interpretation._", "", result.summary.trim() || "_No summary._", "");

  if (result.warnings.length > 0) {
    out.push("## Warnings", "");
    for (const w of result.warnings) out.push(`- ${w}`);
    out.push("");
  }

  // Findings grouped by category; empty sections are left out. Matches are not issues and are omitted.
  const byCategory = (c: FindingCategory) => sortFindings(result.findings.filter((f) => f.category === c));
  const findingLines = (findings: readonly Finding[]) => {
    findings.forEach((f, i) => {
      out.push(
        `${i + 1}. **${f.title.trim()}** — ${SEVERITY_LABEL[f.severity]} severity · ${KIND_LABEL[f.kind]} · confidence ${Math.round(f.confidence * 100)}%`,
      );
      if (f.detail.trim()) out.push(`   ${f.detail.trim()}`);
      out.push(...sourceLines(f.sources, "   "));
    });
  };
  const discrepancies = byCategory("discrepancy");
  const risks = byCategory("risk");
  const missingFindings = byCategory("missing");
  const insights = byCategory("insight");

  if (discrepancies.length + risks.length + missingFindings.length + insights.length + result.missing.length === 0) {
    out.push("## Discrepancies", "", "_No discrepancies found._", "");
  }
  for (const [heading, findings] of [
    ["Discrepancies", discrepancies],
    ["Risks", risks],
  ] as const) {
    if (findings.length === 0) continue;
    out.push(`## ${heading}`, "");
    findingLines(findings);
    out.push("");
  }
  if (missingFindings.length > 0 || result.missing.length > 0) {
    out.push("## Missing information", "");
    findingLines(missingFindings);
    if (missingFindings.length > 0 && result.missing.length > 0) out.push("");
    for (const m of result.missing) {
      const where = m.expectedIn ? ` (expected in ${m.expectedIn})` : "";
      out.push(`- **${m.item.trim()}**${where}: ${m.reason.trim()}`);
      out.push(...sourceLines(m.sources, "  "));
    }
    out.push("");
  }
  if (insights.length > 0) {
    out.push("## Insights", "");
    findingLines(insights);
    out.push("");
  }

  out.push("## Comparison", "");
  if (result.comparison.length === 0) {
    out.push("_No comparable fields._", "");
  } else {
    const docs = result.documents;
    out.push(`| Field | Status | ${docs.map((d) => cell(d.name)).join(" | ")} |`);
    out.push(`| --- | --- | ${docs.map(() => "---").join(" | ")} |`);
    for (const row of result.comparison) {
      const values = docs.map((d) => {
        const c = row.cells.find((x) => x.documentId === d.id);
        if (!c || c.value === null) return "—";
        const loc = c.source ? ` (${c.source.locator})` : "";
        return cell(`${c.value}${loc}`);
      });
      out.push(`| ${cell(row.label)} | ${STATUS_LABEL[row.status]} | ${values.join(" | ")} |`);
    }
    const notes = result.comparison.filter((r) => r.note);
    if (notes.length > 0) {
      out.push("");
      for (const r of notes) out.push(`- ${r.label}: ${r.note ?? ""}`);
    }
    out.push("");
  }

  out.push("## Key values by document", "");
  if (result.perDocument.length === 0) out.push("_No per-document results._", "");
  for (const doc of result.perDocument) {
    out.push(`### ${doc.documentName}`, "");
    if (doc.summary.trim()) out.push(doc.summary.trim(), "");
    if (doc.truncated) out.push("_Only the most relevant parts of this document were analysed._", "");
    if (doc.facts.length === 0) {
      out.push("_No key values extracted._", "");
      continue;
    }
    out.push("| Field | Value | Locator | Quote |", "| --- | --- | --- | --- |");
    for (const f of doc.facts) {
      const quote = `"${inlineQuote(f.source.quote)}"${f.source.verified ? "" : " (unverified)"}`;
      out.push(`| ${cell(f.label)} | ${cell(f.value)} | ${cell(f.source.locator)} | ${cell(quote)} |`);
    }
    out.push("");
  }

  return `${out.join("\n").trimEnd()}\n`;
}

export function analysisToJson(result: AnalysisResult): string {
  return `${JSON.stringify(result, null, 2)}\n`;
}
