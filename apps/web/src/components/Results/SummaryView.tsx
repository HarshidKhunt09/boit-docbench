import type { AnalysisResult, Severity } from "@docbench/shared";
import { AlertTriangle } from "lucide-react";
import { SEVERITY_LABEL, SEVERITIES_SORTED, formatNumber, truncateMiddle } from "../../lib/format";
import { Dot, KindTag, Tag } from "../ui/Tag";
import { FormatBadge } from "../ui/FormatBadge";
import { SEVERITY_TONE } from "./FindingsList";

export function SummaryView({ result, onOpenDoc }: { result: AnalysisResult; onOpenDoc: (id: string) => void }) {
  const { stats } = result;
  const bySeverity = (sev: Severity) => result.findings.filter((f) => f.severity === sev).length;
  const formatOf = new Map(result.documents.map((d) => [d.id, d.format]));

  return (
    <div className="summary">
      <section className="summary__block">
        <div className="summary__label">
          <h3>Consolidated summary</h3>
          <KindTag kind="ai_interpretation" />
        </div>
        <p className="summary__text">{result.summary || "No summary was produced."}</p>
      </section>

      <dl className="stats">
        <div>
          <dt>Findings</dt>
          <dd>
            <span className="stats__big num">{result.findings.length}</span>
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
          </dd>
        </div>
        <div>
          <dt>Documents analysed</dt>
          <dd>
            <span className="stats__big num">{stats.documentsAnalysed}</span>
          </dd>
        </div>
        <div>
          <dt>Chunks read</dt>
          <dd>
            <span className="stats__big num">
              {formatNumber(stats.chunksUsed)}
              <span className="stats__of">/{formatNumber(stats.chunksTotal)}</span>
            </span>
          </dd>
        </div>
      </dl>

      {result.warnings.length > 0 && (
        <section className="summary__block" aria-label="Warnings">
          <h3 className="summary__h">Warnings</h3>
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
        <section className="summary__block">
          <h3 className="summary__h">Per document</h3>
          <ul className="perdoc">
            {result.perDocument.map((d) => {
              const fmt = formatOf.get(d.documentId);
              return (
                <li key={d.documentId}>
                  <div className="perdoc__head">
                    {fmt && <FormatBadge format={fmt} />}
                    <button type="button" className="perdoc__name" title={d.documentName} onClick={() => onOpenDoc(d.documentId)}>
                      {truncateMiddle(d.documentName, 44)}
                    </button>
                    {d.truncated && <Tag tone="amber">Partially read</Tag>}
                  </div>
                  <p>{d.summary}</p>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
