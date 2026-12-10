import { useState } from "react";
import type { DocumentFormat, PerDocumentResult, SourceRef } from "@docbench/shared";
import { ChevronRight, Database, Quote } from "lucide-react";
import { plural } from "../../lib/format";
import { Tag } from "../ui/Tag";
import { EmptyState } from "../ui/EmptyState";
import { FileTile } from "../ui/FileTile";
import { SourceChip } from "./SourceChip";

function DocSection({
  doc,
  format,
  defaultOpen,
  showQuotes,
  onOpen,
}: {
  doc: PerDocumentResult;
  format: DocumentFormat | "unknown";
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
          <ChevronRight size={16} className="kv__chevron" aria-hidden />
          <FileTile format={format} size="sm" />
          <span className="kv__name" title={doc.documentName}>{doc.documentName}</span>
          {doc.truncated && <Tag tone="amber" title="Only the most relevant parts of this document were analysed">Partially read</Tag>}
          <span className="kv__count">{plural(doc.facts.length, "value")}</span>
        </button>
      </h3>
      {open && (
        <div id={panelId} className="kv__body">
          {doc.facts.length === 0 ? (
            <p className="kv__none">No key values were extracted from this document.</p>
          ) : (
            <table className="facts">
              <thead>
                <tr>
                  <th scope="col" className="facts__label">Label</th>
                  <th scope="col">Value</th>
                  <th scope="col" className="facts__src">Source</th>
                </tr>
              </thead>
              <tbody>
                {doc.facts.map((f, i) => (
                  <tr key={`${f.field}-${i}`}>
                    <th scope="row" className="facts__label">{f.label}</th>
                    <td>
                      <span className="facts__value">{f.value}</span>
                      {showQuotes && <q className="facts__quote">{f.source.quote}</q>}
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

export function KeyValuesView({
  docs,
  formats,
  onOpen,
}: {
  docs: readonly PerDocumentResult[];
  formats: ReadonlyMap<string, DocumentFormat>;
  onOpen: (s: SourceRef) => void;
}) {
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
        <button type="button" className="btn btn--secondary btn--sm" aria-pressed={showQuotes} onClick={() => setShowQuotes((s) => !s)}>
          <Quote size={16} aria-hidden /> {showQuotes ? "Hide quotes" : "Show quotes"}
        </button>
      </div>
      {docs.map((d, i) => (
        <DocSection
          key={d.documentId}
          doc={d}
          format={formats.get(d.documentId) ?? "unknown"}
          defaultOpen={i < 3}
          showQuotes={showQuotes}
          onOpen={onOpen}
        />
      ))}
    </div>
  );
}
