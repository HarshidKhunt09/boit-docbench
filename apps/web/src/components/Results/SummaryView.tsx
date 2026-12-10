import type { AnalysisResult, Severity } from "@docbench/shared";
import { formatDuration, formatNumber, formatRelative, plural, truncateMiddle } from "../../lib/format";
import { Dot, KindTag, Tag } from "../ui/Tag";
import { FileTile } from "../ui/FileTile";
import { SEVERITY_TONE } from "./FindingsList";

export function SummaryView({ result, onOpenDoc }: { result: AnalysisResult; onOpenDoc: (id: string) => void }) {
  const { stats } = result;
  const discrepancies = result.findings.filter((f) => f.category !== "match");
  const bySeverity = (...sev: Severity[]) => discrepancies.filter((f) => sev.includes(f.severity)).length;
  const formatOf = new Map(result.documents.map((d) => [d.id, d.format]));
  const pct = stats.citationsTotal ? stats.citationsVerified / stats.citationsTotal : 1;
  const sevRows: { label: string; tone: Severity; n: number }[] = [
    { label: "High", tone: "high", n: bySeverity("high") },
    { label: "Medium", tone: "medium", n: bySeverity("medium") },
    { label: "Low + info", tone: "low", n: bySeverity("low", "info") },
  ];

  return (
    <div className="summary">
      <section className="summary__block" aria-labelledby="summary-h">
        <div className="summary__label">
          <h3 id="summary-h" className="block-title">Summary</h3>
          <KindTag kind="ai_interpretation" />
        </div>
        <p className="summary__text">{result.summary || "No summary was produced for this run."}</p>
      </section>

      <dl className="metrics">
        <div className="metric">
          <dt>Findings</dt>
          <dd>
            <span className="metric__big">{formatNumber(discrepancies.length)}</span>
            <span className="metric__sev">
              {sevRows.map((r) => (
                <span key={r.label}>
                  <Dot tone={SEVERITY_TONE[r.tone]} />
                  <span className="num">{r.n}</span> {r.label.toLowerCase()}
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
            <span
              className="meter"
              role="meter"
              aria-valuemin={0}
              aria-valuemax={stats.citationsTotal}
              aria-valuenow={stats.citationsVerified}
              aria-label="Citations verified"
            >
              <span style={{ width: `${Math.round(pct * 100)}%` }} className={pct < 0.9 ? "is-low" : ""} />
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
            <span className="metric__note">Ran {formatRelative(result.createdAt)}</span>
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
                      {truncateMiddle(d.documentName, 48)}
                    </button>
                    <span className="perdoc__facts">{plural(d.facts.length, "value")}</span>
                    {d.truncated && <Tag tone="amber">Partially read</Tag>}
                  </div>
                  {d.summary && <p className="perdoc__text">{d.summary}</p>}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
