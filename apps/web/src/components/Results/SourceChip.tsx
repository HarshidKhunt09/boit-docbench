import { AlertTriangle, FileText } from "lucide-react";
import type { SourceRef } from "@docbench/shared";
import { truncateMiddle } from "../../lib/format";

export function SourceChip({ source, onOpen, showName = true }: { source: SourceRef; onOpen: (s: SourceRef) => void; showName?: boolean }) {
  const title = `${source.documentName} · ${source.locator}\n“${source.quote}”${source.verified ? "" : "\nUnverified: quote not found in the document text"}`;
  return (
    <button
      type="button"
      className={`source-chip${source.verified ? "" : " source-chip--unverified"}`}
      title={title}
      onClick={() => onOpen(source)}
      aria-label={`Open ${source.documentName} at ${source.locator}${source.verified ? "" : " (unverified quote)"}`}
    >
      {source.verified ? <FileText size={11} aria-hidden /> : <AlertTriangle size={11} aria-hidden />}
      {showName && <span className="source-chip__name">{truncateMiddle(source.documentName, 28)}</span>}
      {showName && <span className="source-chip__sep">·</span>}
      <span className="source-chip__loc">{source.locator}</span>
    </button>
  );
}

export function SourceList({ sources, onOpen }: { sources: readonly SourceRef[]; onOpen: (s: SourceRef) => void }) {
  if (sources.length === 0) return null;
  return (
    <div className="source-list">
      {sources.map((s, i) => (
        <SourceChip key={`${s.documentId}-${s.locator}-${i}`} source={s} onOpen={onOpen} />
      ))}
    </div>
  );
}
