import type { AnalysisResult, Severity } from "@docbench/shared";
import { AlertTriangle } from "lucide-react";
import { SEVERITY_LABEL, SEVERITIES_SORTED, formatDuration, formatNumber, providerLabel, truncateMiddle } from "../../lib/format";
import { Dot, KindTag, Tag } from "../ui/Tag";
import { FileTile } from "../ui/FileTile";
import { SEVERITY_TONE } from "./FindingsList";

export function SummaryView({ result, onOpenDoc }: { result: AnalysisResult; onOpenDoc: (id: string) => void }) {
  const { stats } = result;
  const bySeverity = (sev: Severity) => result.findings.filter((f) => f.severity === sev).length;
  const formatOf = new Map(result.documents.map((d) => [d.id, d.format]));
  const pct = stats.citationsTotal ? stats.citationsVerified / stats.citationsTotal : 1;

  return (
    <div className="summary">
      <dl className="stats">
        <div>
          <dt>Findings</dt>
          <dd>
            <span className="stats__big num">{result.findings.length}</span>
            <span className="sev-bar" aria-hidden>
              {SEVERITIES_SORTED.map((s) =>
                bySeverity(s) > 0 ? <span key={s} className={`sev-bar__seg sev-bar__seg--${s}`} style={{ flexGrow: bySeverity(s) }} /> : null,
              )}
            </span>
            <span className="stats__sev">
              {SEVERITIES_SORTED.filter((s) => bySeverity(s) > 0).map((s) => (
                <span key={s}>
                  <Dot tone={SEVERITY_TONE[s]} /> {bySeverity(s)} {SEVERITY_LABEL[s].toLowerCase()}
                </span>
              ))}
            </span>
          </dd>
        </div>
        <div>
          <dt>Citations verified</dt>
          <dd>
            <span className="stats__big num">
              {stats.citationsVerified}
              <span className="stats__of">/{stats.citationsTotal}</span>
            </span>
            <span className="meter" role="meter" aria-valuemin={0} aria-valuemax={stats.citationsTotal} aria-valuenow={stats.citationsVerified} aria-label="Citations verified">
              <span style={{ width: `${Math.round(pct * 100)}%` }} className={pct < 1 ? "is-partial" : ""} />
            </span>
            <span className="stats__note">{pct < 1 ? `${stats.citationsTotal - stats.citationsVerified} not found in source text` : "All quotes found in source text"}</span>
          </dd>
        </div>
        <div>
          <dt>Coverage</dt>
          <dd>
            <span className="stats__big num">
              {formatNumber(stats.chunksUsed)}
              <span className="stats__of">/{formatNumber(stats.chunksTotal)}</span>
            </span>
            <span className="stats__note">chunks read across {stats.documentsAnalysed} documents</span>
          </dd>
        </div>
        <div>
          <dt>Run</dt>
          <dd>
            <span className="stats__big num">{formatDuration(stats.durationMs)}</span>
            <span className="stats__note">{providerLabel(result.provider, result.model)}</span>
          </dd>
        </div>
      </dl>

      <section className="summary__block">
        <div className="summary__label">
          <h3 className="block-title">Consolidated summary</h3>
          <KindTag kind="ai_interpretation" />
        </div>
        <p className="summary__text">{result.summary || "No summary was produced."}</p>
      </section>

      {result.warnings.length > 0 && (
        <section className="summary__block" aria-labelledby="warnings-h">
          <h3 id="warnings-h" className="block-title">Warnings</h3>
          <ul className="warnings">
            {result.warnings.map((w, i) => (
              <li key={i}>
                <AlertTriangle size={13} aria-hidden /> {w}
              </li>
            ))}
          </ul>
        </section>
      )}

      {result.perDocument.length > 0 && (
        <section className="summary__block" aria-labelledby="perdoc-h">
          <h3 id="perdoc-h" className="block-title">Per document</h3>
          <ul className="perdoc">
            {result.perDocument.map((d) => {
              const fmt = formatOf.get(d.documentId);
              return (
                <li key={d.documentId}>
                  <FileTile format={fmt ?? "unknown"} size="sm" />
                  <div className="perdoc__main">
                    <div className="perdoc__head">
                      <button type="button" className="perdoc__name" title={d.documentName} onClick={() => onOpenDoc(d.documentId)}>
                        {truncateMiddle(d.documentName, 48)}
                      </button>
                      <span className="perdoc__facts num">{d.facts.length} values</span>
                      {d.truncated && <Tag tone="amber">Partially read</Tag>}
                    </div>
                    <p>{d.summary}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
