import type { AnalysisResult, Severity } from "@docbench/shared";
import { formatDuration, formatNumber, plural, providerLabel } from "../../lib/format";
import { Dot, KindTag, Tag } from "../ui/Tag";
import { FileTile } from "../ui/FileTile";
import { Prose } from "../ui/Prose";
import { SEVERITY_TONE } from "./FindingsList";

export function SummaryView({ result, onOpenDoc }: { result: AnalysisResult; onOpenDoc: (id: string) => void }) {
  const { stats } = result;
  const discrepancies = result.findings.filter((f) => f.category !== "match");
  const bySeverity = (...sev: Severity[]) => discrepancies.filter((f) => sev.includes(f.severity)).length;
  const formatOf = new Map(result.documents.map((d) => [d.id, d.format]));
  const unverified = Math.max(0, stats.citationsTotal - stats.citationsVerified);
  const sevRows = (
    [
      { label: "high", tone: "high", n: bySeverity("high") },
      { label: "medium", tone: "medium", n: bySeverity("medium") },
      { label: "low", tone: "low", n: bySeverity("low", "info") },
    ] as { label: string; tone: Severity; n: number }[]
  ).filter((r) => r.n > 0);

  return (
    <div className="summary">
      <section className="summary__block" aria-label="Summary">
        <p className="summary__text">
          <Prose text={result.summary || "No summary was produced for this run."} />
        </p>
        <div className="summary__label">
          <KindTag kind="ai_interpretation" />
        </div>
      </section>

      <dl className="metrics">
        <div className="metric">
          <dt>Findings</dt>
          <dd>
            <span className="metric__big">{formatNumber(discrepancies.length)}</span>
            <span className="metric__sev">
              {sevRows.length === 0
                ? "No discrepancies"
                : sevRows.map((r) => (
                    <span key={r.label}>
                      <Dot tone={SEVERITY_TONE[r.tone]} />
                      <span className="num">{r.n}</span> {r.label}
                    </span>
                  ))}
            </span>
          </dd>
        </div>
        <div className="metric">
          <dt>Citations verified</dt>
          <dd>
            <span className="metric__big">
              {formatNumber(stats.citationsVerified)}
              <span className="metric__of"> of {formatNumber(stats.citationsTotal)}</span>
            </span>
            <span className={`metric__note${unverified > 0 ? " is-warn" : ""}`}>
              {unverified > 0 ? `${formatNumber(unverified)} unverified` : "All quotes found in the documents"}
            </span>
          </dd>
        </div>
        <div className="metric">
          <dt>Documents analysed</dt>
          <dd>
            <span className="metric__big">{formatNumber(stats.documentsAnalysed)}</span>
            <span className="metric__note">
              {formatNumber(stats.chunksUsed)} of {formatNumber(stats.chunksTotal)} passages read
            </span>
          </dd>
        </div>
        <div className="metric">
          <dt>Duration</dt>
          <dd>
            <span className="metric__big">{formatDuration(stats.durationMs)}</span>
            <span className="metric__note">{providerLabel(result.provider)}</span>
          </dd>
        </div>
      </dl>

      {result.perDocument.length > 0 && (
        <section className="summary__block" aria-labelledby="perdoc-h">
          <h3 id="perdoc-h" className="block-title">Per document</h3>
          <ul className="perdoc">
            {result.perDocument.map((d) => (
              <li key={d.documentId}>
                <FileTile format={formatOf.get(d.documentId) ?? "unknown"} size="sm" />
                <div className="perdoc__main">
                  <div className="perdoc__head">
                    <button type="button" className="perdoc__name" title={d.documentName} onClick={() => onOpenDoc(d.documentId)}>
                      {d.documentName}
                    </button>
                    <span className="perdoc__facts">{plural(d.facts.length, "value")}</span>
                    {d.truncated && <Tag tone="amber">Partially read</Tag>}
                  </div>
                  {d.summary && (
                    <p className="perdoc__text">
                      <Prose text={d.summary} />
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
