import { useEffect, useMemo, useState } from "react";
import type { AnalysisResult, SourceRef } from "@docbench/shared";
import { AlertTriangle, ChevronDown, RotateCw } from "lucide-react";
import { formatDuration, formatNumber, plural, providerLabel } from "../../lib/format";
import { Tabs, type TabDef } from "../ui/Tabs";
import { KindTag } from "../ui/Tag";
import { CopyMenu } from "./CopyMenu";
import { SummaryView } from "./SummaryView";
import { FindingsList } from "./FindingsList";
import { ComparisonTable } from "./ComparisonTable";
import { MissingList } from "./MissingList";
import { KeyValuesView } from "./KeyValuesView";

type TabKey = "summary" | "findings" | "comparison" | "missing" | "values";

/** Run warnings as one compact amber note; more than one collapse behind a toggle. */
function Warnings({ warnings }: { warnings: readonly string[] }) {
  const [open, setOpen] = useState(false);
  if (warnings.length === 0) return null;
  const collapsible = warnings.length > 1;
  const shown = collapsible && !open ? [] : warnings;
  return (
    <div className="run-warn" role="note">
      <div className="run-warn__head">
        <AlertTriangle size={16} aria-hidden className="run-warn__icon" />
        {collapsible ? (
          <button type="button" className="run-warn__toggle" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
            {plural(warnings.length, "warning")} for this run
            <ChevronDown size={16} aria-hidden className="run-warn__chevron" />
          </button>
        ) : (
          <span className="run-warn__one">{warnings.length === 1 ? warnings[0] : plural(warnings.length, "warning")}</span>
        )}
      </div>
      {warnings.length > 1 && shown.length > 0 && (
        <ul className="run-warn__list">
          {shown.map((w, i) => (
            <li key={i}>{w}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function ResultsView({
  result,
  stale,
  onOpenSource,
  onOpenDoc,
  onRerun,
}: {
  result: AnalysisResult;
  stale: boolean;
  onRerun: () => void;
  onOpenSource: (s: SourceRef) => void;
  onOpenDoc: (id: string) => void;
}) {
  const [tab, setTab] = useState<TabKey>("summary");
  useEffect(() => setTab("summary"), [result.id]);

  const discrepancies = useMemo(() => result.findings.filter((f) => f.category !== "match"), [result.findings]);
  const formats = useMemo(() => new Map(result.documents.map((d) => [d.id, d.format])), [result.documents]);
  const factCount = result.perDocument.reduce((n, d) => n + d.facts.length, 0);
  const hasHigh = discrepancies.some((f) => f.severity === "high");
  const { stats } = result;
  const pct = stats.citationsTotal ? stats.citationsVerified / stats.citationsTotal : 1;

  const tabs: TabDef<TabKey>[] = [
    { key: "summary", label: "Summary" },
    { key: "findings", label: "Discrepancies", count: discrepancies.length, alert: hasHigh },
    { key: "comparison", label: "Comparison", count: result.comparison.length },
    { key: "missing", label: "Missing info", count: result.missing.length },
    { key: "values", label: "Key values", count: factCount },
  ];

  return (
    <section className={`card results${stale ? " results--stale" : ""}`} aria-label="Analysis results">
      <header className="results__head">
        <div className="results__title">
          <h2 className="results__instruction" title={result.instruction}>
            {result.instruction}
          </h2>
          <p className="results__meta">
            <span>{providerLabel(result.provider)}</span>
            <span className="num">{formatDuration(stats.durationMs)}</span>
            <span>{plural(result.documents.length, "document")}</span>
            <span className={`tag ${pct < 0.9 ? "tag--amber" : "tag--neutral"} results__cites`}>
              <span className="num">
                {formatNumber(stats.citationsVerified)} of {formatNumber(stats.citationsTotal)}
              </span>
              citations verified
            </span>
          </p>
        </div>
        <div className="results__actions">
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            onClick={onRerun}
            disabled={stale}
            title="Run the same instruction on the same documents again"
          >
            <RotateCw size={16} aria-hidden /> Re-run
          </button>
          <CopyMenu result={result} />
        </div>
      </header>
      {result.warnings.length > 0 && (
        <div className="results__warn">
          <Warnings warnings={result.warnings} />
        </div>
      )}
      <p className="legend" aria-label="Legend">
        <span>
          <KindTag kind="extracted_fact" /> Stated in a document, quote checked
        </span>
        <span className="legend__sep" aria-hidden>
          ·
        </span>
        <span>
          <KindTag kind="ai_interpretation" /> Reasoned across documents
        </span>
      </p>
      <div className="results__tabs">
        <Tabs tabs={tabs} active={tab} onChange={setTab} idPrefix="results" label="Result views" />
      </div>
      <div className="results__panel" role="tabpanel" id={`results-panel-${tab}`} aria-labelledby={`results-tab-${tab}`} tabIndex={0}>
        {tab === "summary" && <SummaryView result={result} onOpenDoc={onOpenDoc} />}
        {tab === "findings" && <FindingsList findings={discrepancies} onOpen={onOpenSource} />}
        {tab === "comparison" && <ComparisonTable result={result} onOpen={onOpenSource} />}
        {tab === "missing" && <MissingList items={result.missing} onOpen={onOpenSource} />}
        {tab === "values" && <KeyValuesView docs={result.perDocument} formats={formats} onOpen={onOpenSource} />}
      </div>
    </section>
  );
}
