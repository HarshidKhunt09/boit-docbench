import { useState } from "react";
import type { PerDocumentResult, SourceRef } from "@docbench/shared";
import { ChevronRight, Database } from "lucide-react";
import { plural } from "../../lib/format";
import { Tag, UnverifiedTag } from "../ui/Tag";
import { EmptyState } from "../ui/EmptyState";
import { SourceChip } from "./SourceChip";

function DocSection({
  doc,
  defaultOpen,
  showQuotes,
  onOpen,
}: {
  doc: PerDocumentResult;
  defaultOpen: boolean;
  showQuotes: boolean;
  onOpen: (s: SourceRef) => void;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const panelId = `kv-${doc.documentId}`;
  return (
    <section className="kv">
      <h3 className="kv__head">
        <button type="button" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen((o) => !o)}>
          <ChevronRight size={15} className="kv__chevron" aria-hidden />
          <span className="kv__name" title={doc.documentName}>{doc.documentName}</span>
          <span className="kv__count">{plural(doc.facts.length, "value")}</span>
          {doc.truncated && <Tag tone="amber" title="Only the most relevant parts of this document were analysed">Partially read</Tag>}
        </button>
      </h3>
      {open && (
        <div id={panelId} className="kv__body">
          {doc.summary && <p className="kv__summary">{doc.summary}</p>}
          {doc.facts.length === 0 ? (
            <p className="muted kv__none">No key values were extracted from this document.</p>
          ) : (
            <table className="facts">
              <thead>
                <tr>
                  <th scope="col">Field</th>
                  <th scope="col">Value</th>
                  <th scope="col" className="facts__src">Source</th>
                </tr>
              </thead>
              <tbody>
                {doc.facts.map((f, i) => (
                  <tr key={`${f.field}-${i}`}>
                    <th scope="row">{f.label}</th>
                    <td>
                      <span className="facts__value" title={`“${f.source.quote}”`}>{f.value}</span>
                      {showQuotes && <q className="facts__quote">{f.source.quote}</q>}
                      {!f.source.verified && <UnverifiedTag />}
                    </td>
                    <td className="facts__src">
                      <SourceChip source={f.source} onOpen={onOpen} showName={false} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </section>
  );
}

export function KeyValuesView({ docs, onOpen }: { docs: readonly PerDocumentResult[]; onOpen: (s: SourceRef) => void }) {
  const [showQuotes, setShowQuotes] = useState(false);
  if (docs.length === 0) {
    return (
      <EmptyState icon={<Database size={20} />} title="No key values">
        No per-document values were extracted in this run.
      </EmptyState>
    );
  }
  return (
    <div className="kv-list">
      <div className="kv-list__bar">
        <label className="toggle">
          <input type="checkbox" checked={showQuotes} onChange={(e) => setShowQuotes(e.target.checked)} />
          <span className="toggle__track" aria-hidden />
          Show quotes
        </label>
      </div>
      {docs.map((d, i) => (
        <DocSection key={d.documentId} doc={d} defaultOpen={i < 3} showQuotes={showQuotes} onOpen={onOpen} />
      ))}
    </div>
  );
}
