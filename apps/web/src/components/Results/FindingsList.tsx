import { useMemo, useState } from "react";
import type { Finding, FindingKind, Severity, SourceRef } from "@docbench/shared";
import { CheckCircle2 } from "lucide-react";
import { CATEGORY_LABEL, KIND_LABEL, SEVERITY_LABEL, SEVERITY_ORDER, SEVERITIES_SORTED } from "../../lib/format";
import { Dot, KindTag, UnverifiedTag, type TagTone } from "../ui/Tag";
import { EmptyState } from "../ui/EmptyState";
import { SourceList } from "./SourceChip";

export const SEVERITY_TONE: Record<Severity, TagTone> = { high: "red", medium: "amber", low: "slate", info: "teal" };

function FindingRow({ finding, onOpen }: { finding: Finding; onOpen: (s: SourceRef) => void }) {
  const unverified = finding.sources.length > 0 && finding.sources.every((s) => !s.verified);
  return (
    <tr>
      <td className="ft__sev">
        <span className="sev">
          <Dot tone={SEVERITY_TONE[finding.severity]} />
          {SEVERITY_LABEL[finding.severity]}
        </span>
      </td>
      <td className="ft__finding">
        <p className="ft__title">{finding.title}</p>
        {finding.detail && <p className="ft__detail">{finding.detail}</p>}
        <p className="ft__sub">
          <span>{CATEGORY_LABEL[finding.category]}</span>
          <span className="num">{Math.round(finding.confidence * 100)}% confidence</span>
        </p>
      </td>
      <td className="ft__kind">
        <div className="ft__tags">
          <KindTag kind={finding.kind} />
          {unverified && <UnverifiedTag />}
        </div>
      </td>
      <td className="ft__sources">
        <SourceList sources={finding.sources} onOpen={onOpen} />
      </td>
    </tr>
  );
}

type SevFilter = Severity | "all";
type KindFilter = FindingKind | "all";

export function FindingsList({ findings, onOpen }: { findings: readonly Finding[]; onOpen: (s: SourceRef) => void }) {
  const [sev, setSev] = useState<SevFilter>("all");
  const [kind, setKind] = useState<KindFilter>("all");
  const visible = useMemo(
    () => findings.filter((f) => (sev === "all" || f.severity === sev) && (kind === "all" || f.kind === kind)),
    [findings, sev, kind],
  );

  if (findings.length === 0) {
    return (
      <EmptyState icon={<CheckCircle2 size={20} />} title="No discrepancies found">
        The selected documents agree on everything this instruction checked.
      </EmptyState>
    );
  }
  const count = (s: Severity) => findings.filter((f) => f.severity === s).length;

  return (
    <div className="findings">
      <div className="filters" role="toolbar" aria-label="Filter findings">
        <div className="seg" role="group" aria-label="Severity">
          <button type="button" aria-pressed={sev === "all"} onClick={() => setSev("all")}>
            All <span className="num">{findings.length}</span>
          </button>
          {SEVERITIES_SORTED.filter((s) => count(s) > 0).map((s) => (
            <button key={s} type="button" aria-pressed={sev === s} onClick={() => setSev(sev === s ? "all" : s)}>
              <Dot tone={SEVERITY_TONE[s]} /> {SEVERITY_LABEL[s]} <span className="num">{count(s)}</span>
            </button>
          ))}
        </div>
        <div className="seg" role="group" aria-label="Kind">
          {(["all", "extracted_fact", "ai_interpretation"] as const).map((k) => (
            <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}>
              {k === "all" ? "Any kind" : KIND_LABEL[k]}
            </button>
          ))}
        </div>
      </div>
      {visible.length === 0 && <p className="findings__none">No findings match these filters.</p>}
      {visible.length > 0 && (
        <div className="table-wrap">
          <table className="table ft">
            <thead>
              <tr>
                <th scope="col" className="ft__sev">Severity</th>
                <th scope="col">Finding</th>
                <th scope="col" className="ft__kind">Kind</th>
                <th scope="col" className="ft__sources">Sources</th>
              </tr>
            </thead>
            <tbody>
              {[...visible]
                .sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] || b.confidence - a.confidence)
                .map((f) => (
                  <FindingRow key={f.id} finding={f} onOpen={onOpen} />
                ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
