import { FileImage, FileSpreadsheet, FileText, FileType2 } from "lucide-react";
import type { SourceRef } from "@docbench/shared";
import { fileExtension, truncateMiddle } from "../../lib/format";

/** Icon for a file name's extension (source refs carry the name, not the format). */
function FileIcon({ name }: { name: string }) {
  const ext = fileExtension(name);
  const Icon =
    ext === ".csv" ? FileSpreadsheet : ext === ".png" || ext === ".jpg" || ext === ".jpeg" ? FileImage : ext === ".pdf" ? FileType2 : FileText;
  return <Icon size={14} strokeWidth={1.75} aria-hidden className="source-chip__icon" />;
}

/** A cited source: file icon, file name and locator. Opens the source viewer at the quote. */
export function SourceChip({ source, onOpen, showName = true }: { source: SourceRef; onOpen: (s: SourceRef) => void; showName?: boolean }) {
  const title = `${source.documentName} · ${source.locator}\n“${source.quote}”${source.verified ? "" : "\nUnverified: quote not found in the document text"}`;
  return (
    <span className="source">
      <button
        type="button"
        className={`source-chip${showName ? "" : " source-chip--loc"}`}
        title={title}
        onClick={() => onOpen(source)}
        aria-label={`Open ${source.documentName} at ${source.locator}${source.verified ? "" : " (unverified quote)"}`}
      >
        {showName && <FileIcon name={source.documentName} />}
        {showName && <span className="source-chip__name">{truncateMiddle(source.documentName, 24)}</span>}
        <span className="source-chip__loc">{source.locator}</span>
      </button>
      {!source.verified && (
        <span className="tag tag--amber source__flag" title="This quote was not found in the stored document text">
          Unverified
        </span>
      )}
    </span>
  );
}

export function SourceList({ sources, onOpen, stacked = false }: { sources: readonly SourceRef[]; onOpen: (s: SourceRef) => void; stacked?: boolean }) {
  if (sources.length === 0) return null;
  return (
    <div className={`source-list${stacked ? " source-list--stacked" : ""}`}>
      {sources.map((s, i) => (
        <SourceChip key={`${s.documentId}-${s.locator}-${i}`} source={s} onOpen={onOpen} />
      ))}
    </div>
  );
}
