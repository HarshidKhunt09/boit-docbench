import { useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Finding, FindingKind, Severity, SourceRef } from "@docbench/shared";
import { CheckCircle2 } from "lucide-react";
import { KIND_LABEL, SEVERITY_LABEL, SEVERITY_ORDER, SEVERITIES_SORTED } from "../../lib/format";
import { Dot, KindTag, type TagTone } from "../ui/Tag";
import { EmptyState } from "../ui/EmptyState";
import { SourceList } from "./SourceChip";
import { Prose } from "../ui/Prose";

export const SEVERITY_TONE: Record<Severity, TagTone> = { high: "red", medium: "amber", low: "slate", info: "teal" };

/** Detail text clamped to three lines, with a toggle only when it actually overflows. */
function Detail({ text }: { text: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const [open, setOpen] = useState(false);
  const [overflows, setOverflows] = useState(false);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || open) return;
    const check = () => setOverflows(el.scrollHeight > el.clientHeight + 1);
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, [text, open]);

  return (
    <>
      <p ref={ref} className={`finding__detail${open ? "" : " is-clamped"}`}>
        <Prose text={text} />
      </p>
      {(overflows || open) && (
        <button type="button" className="finding__more" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          {open ? "Show less" : "Show more"}
        </button>
      )}
    </>
  );
}

function FindingRow({ finding, onOpen }: { finding: Finding; onOpen: (s: SourceRef) => void }) {
  return (
    <tr>
      <td className="ft__finding">
        <p className="finding__title">
          <Prose text={finding.title} />
        </p>
        {finding.detail && <Detail text={finding.detail} />}
      </td>
      <td className="ft__kind">
        <KindTag kind={finding.kind} />
      </td>
      <td className="ft__sources">
        {finding.sources.length > 0 ? <SourceList sources={finding.sources} onOpen={onOpen} stacked /> : <span className="cell-none">No source</span>}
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
    () =>
      findings
        .filter((f) => (sev === "all" || f.severity === sev) && (kind === "all" || f.kind === kind))
        .sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] || b.confidence - a.confidence),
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
  const kindCount = (k: FindingKind) => findings.filter((f) => f.kind === k).length;

  return (
    <div className="findings">
      <div className="filters" role="toolbar" aria-label="Filter findings">
        <div className="seg" role="group" aria-label="Severity">
          <button type="button" aria-pressed={sev === "all"} onClick={() => setSev("all")}>
            All <span className="seg__n">{findings.length}</span>
          </button>
          {SEVERITIES_SORTED.filter((s) => count(s) > 0).map((s) => (
            <button key={s} type="button" aria-pressed={sev === s} onClick={() => setSev(sev === s ? "all" : s)}>
              <Dot tone={SEVERITY_TONE[s]} />
              {SEVERITY_LABEL[s]} <span className="seg__n">{count(s)}</span>
            </button>
          ))}
        </div>
        <div className="seg" role="group" aria-label="Kind">
          {(["all", "extracted_fact", "ai_interpretation"] as const).map((k) => (
            <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}>
              {k === "all" ? "Any kind" : KIND_LABEL[k]}
              {k !== "all" && <span className="seg__n">{kindCount(k)}</span>}
            </button>
          ))}
        </div>
      </div>
      {visible.length === 0 ? (
        <div className="panel-empty">
          <p className="panel-empty__title">No findings match these filters</p>
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            onClick={() => {
              setSev("all");
              setKind("all");
            }}
          >
            Clear filters
          </button>
        </div>
      ) : (
        <div className="table-wrap">
          <table className="table ft">
            <thead>
              <tr>
                <th scope="col">Finding</th>
                <th scope="col" className="ft__kind">Kind</th>
                <th scope="col" className="ft__sources">Sources</th>
              </tr>
            </thead>
            {SEVERITIES_SORTED.map((s) => {
              const group = visible.filter((f) => f.severity === s);
              if (group.length === 0) return null;
              return (
                <tbody key={s}>
                  <tr className="ft__group">
                    <th scope="colgroup" colSpan={3}>
                      <span className="sev">
                        <Dot tone={SEVERITY_TONE[s]} />
                        {SEVERITY_LABEL[s]}
                        <span className="sev__n num">{group.length}</span>
                      </span>
                    </th>
                  </tr>
                  {group.map((f) => (
                    <FindingRow key={f.id} finding={f} onOpen={onOpen} />
                  ))}
                </tbody>
              );
            })}
          </table>
        </div>
      )}
    </div>
  );
}
