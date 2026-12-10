import type { Finding, Severity, SourceRef } from "@docbench/shared";
import { CheckCircle2 } from "lucide-react";
import { CATEGORY_LABEL, SEVERITY_LABEL, SEVERITIES_SORTED } from "../../lib/format";
import { Dot, KindTag, Tag, UnverifiedTag, type TagTone } from "../ui/Tag";
import { EmptyState } from "../ui/EmptyState";
import { SourceList } from "./SourceChip";

export const SEVERITY_TONE: Record<Severity, TagTone> = { high: "red", medium: "amber", low: "slate", info: "teal" };

function FindingCard({ finding, onOpen }: { finding: Finding; onOpen: (s: SourceRef) => void }) {
  const unverified = finding.sources.length > 0 && finding.sources.every((s) => !s.verified);
  return (
    <article className="finding">
      <header className="finding__head">
        <h4 className="finding__title">{finding.title}</h4>
        <div className="finding__tags">
          <Tag>{CATEGORY_LABEL[finding.category]}</Tag>
          <KindTag kind={finding.kind} />
          {unverified && <UnverifiedTag />}
        </div>
      </header>
      {finding.detail && <p className="finding__detail">{finding.detail}</p>}
      <footer className="finding__foot">
        <SourceList sources={finding.sources} onOpen={onOpen} />
        <span className="finding__conf num" title="Model-reported confidence">
          {Math.round(finding.confidence * 100)}% confidence
        </span>
      </footer>
    </article>
  );
}

export function FindingsList({ findings, onOpen }: { findings: readonly Finding[]; onOpen: (s: SourceRef) => void }) {
  if (findings.length === 0) {
    return (
      <EmptyState icon={<CheckCircle2 size={20} />} title="No discrepancies found">
        The selected documents agree on everything this instruction checked.
      </EmptyState>
    );
  }
  return (
    <div className="findings">
      {SEVERITIES_SORTED.map((sev) => {
        const group = findings
          .filter((f) => f.severity === sev)
          .sort((a, b) => b.confidence - a.confidence);
        if (group.length === 0) return null;
        return (
          <section key={sev} className="findings__group" aria-label={`${SEVERITY_LABEL[sev]} severity`}>
            <h3 className="group-head">
              <Dot tone={SEVERITY_TONE[sev]} />
              {SEVERITY_LABEL[sev]}
              <span className="group-head__count">{group.length}</span>
            </h3>
            {group.map((f) => (
              <FindingCard key={f.id} finding={f} onOpen={onOpen} />
            ))}
          </section>
        );
      })}
    </div>
  );
}
