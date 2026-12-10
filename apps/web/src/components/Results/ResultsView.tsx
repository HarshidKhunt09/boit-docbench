import { useEffect, useMemo, useState } from "react";
import type { AnalysisResult, SourceRef } from "@docbench/shared";
import { AlertTriangle, RotateCw } from "lucide-react";
import { formatDuration, formatRelative, providerLabel } from "../../lib/format";
import { Tabs, type TabDef } from "../ui/Tabs";
import { KindTag } from "../ui/Tag";
import { CopyMenu } from "./CopyMenu";
import { SummaryView } from "./SummaryView";
import { FindingsList } from "./FindingsList";
import { ComparisonTable } from "./ComparisonTable";
import { MissingList } from "./MissingList";
import { KeyValuesView } from "./KeyValuesView";

type TabKey = "summary" | "findings" | "comparison" | "missing" | "values";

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
  const mismatches = result.comparison.filter((r) => r.status === "mismatch").length;
  const factCount = result.perDocument.reduce((n, d) => n + d.facts.length, 0);
  const { stats } = result;
  const allVerified = stats.citationsVerified === stats.citationsTotal;

  const tabs: TabDef<TabKey>[] = [
    { key: "summary", label: "Summary" },
    { key: "findings", label: "Discrepancies", count: discrepancies.length, alert: true },
    { key: "comparison", label: "Comparison", count: result.comparison.length, alert: mismatches > 0 },
    { key: "missing", label: "Missing info", count: result.missing.length, alert: true },
    { key: "values", label: "Key values", count: factCount },
  ];

  return (
    <section className={`card results${stale ? " results--stale" : ""}`} aria-label="Analysis results">
      <header className="results__head">
        <div className="results__title">
                    <h2 className="results__instruction">{result.instruction}</h2>
          <p className="results__meta">
            <span>{formatRelative(result.createdAt)}</span>
            <span>{providerLabel(result.provider)}</span>
            <span className="num">{formatDuration(stats.durationMs)}</span>
            <span>{result.documents.length} documents</span>
            <span className={allVerified ? "" : "results__meta-warn"}>
              {!allVerified && <AlertTriangle size={12} aria-hidden />}
              <span className="num">
                {stats.citationsVerified} of {stats.citationsTotal}
              </span>{" "}
              citations verified
            </span>
            {result.warnings.length > 0 && (
              <button type="button" className="results__meta-warn link-plain" onClick={() => setTab("summary")}>
                <AlertTriangle size={12} aria-hidden /> {result.warnings.length} warning{result.warnings.length === 1 ? "" : "s"}
              </button>
            )}
          </p>
        </div>
        <div className="results__actions">
          <button type="button" className="btn btn--ghost btn--sm" onClick={onRerun} disabled={stale} title="Run the same instruction on the same documents again">
            <RotateCw size={14} aria-hidden /> Re-run
          </button>
          <CopyMenu result={result} />
        </div>
      </header>
      <div className="legend" aria-label="Legend">
        <span>
          <KindTag kind="extracted_fact" /> stated in a cited document, quote checked
        </span>
        <span>
          <KindTag kind="ai_interpretation" /> concluded by comparing cited facts, e.g. a mismatch across documents
        </span>
      </div>
      <Tabs tabs={tabs} active={tab} onChange={setTab} idPrefix="results" label="Result views" />
      <div className="results__panel" role="tabpanel" id={`results-panel-${tab}`} aria-labelledby={`results-tab-${tab}`} tabIndex={0}>
        {tab === "summary" && <SummaryView result={result} onOpenDoc={onOpenDoc} />}
        {tab === "findings" && <FindingsList findings={discrepancies} onOpen={onOpenSource} />}
        {tab === "comparison" && <ComparisonTable result={result} onOpen={onOpenSource} />}
        {tab === "missing" && <MissingList items={result.missing} onOpen={onOpenSource} />}
        {tab === "values" && <KeyValuesView docs={result.perDocument} onOpen={onOpenSource} />}
      </div>
    </section>
  );
}
