import { useState } from "react";
import { AlertTriangle, Eye, Trash2 } from "lucide-react";
import type { DocumentSummary } from "@docbench/shared";
import { documentShape, formatNumber, formatRelative, plural } from "../../lib/format";
import { FileTile } from "../ui/FileTile";
import { Spinner } from "../ui/Spinner";

export function DocumentRow({
  doc,
  checked,
  active,
  onToggle,
  onOpen,
  onDelete,
}: {
  doc: DocumentSummary;
  checked: boolean;
  active: boolean;
  onToggle: () => void;
  onOpen: () => void;
  onDelete: () => Promise<string | null>;
}) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const shape = documentShape(doc);

  return (
    <li className={`doc-row${active ? " is-active" : ""}${checked ? " is-checked" : ""}${confirming ? " is-confirming" : ""}`}>
      <input type="checkbox" className="checkbox" checked={checked} onChange={onToggle} aria-label={`Include ${doc.originalName} in analysis`} />
      <FileTile format={doc.format} />
      <div className="doc-row__main">
        <button type="button" className="doc-row__name" onClick={onOpen} title={`${doc.originalName}\nAdded ${formatRelative(doc.createdAt)}`}>
          {doc.originalName}
        </button>
        <div className="doc-row__meta">
          <span className="doc-row__status">
            <span className="dot dot--green" aria-hidden /> Ready
          </span>
          {shape && <span>{shape}</span>}
          <span className="num">{formatNumber(doc.charCount)} chars</span>
          {doc.warnings.length > 0 && (
            <span className="doc-row__warn" title={doc.warnings.join("\n")}>
              <AlertTriangle size={11} aria-hidden /> {plural(doc.warnings.length, "warning")}
            </span>
          )}
        </div>
        {error && (
          <p className="doc-row__error" role="alert">
            {error}
          </p>
        )}
        {confirming && (
          <div className="doc-row__confirm" role="group" aria-label={`Confirm delete ${doc.originalName}`}>
            <span>Remove from case?</span>
            <button
              type="button"
              className="btn btn--danger btn--xs"
              disabled={busy}
              autoFocus
              onClick={async () => {
                setBusy(true);
                const err = await onDelete();
                setBusy(false);
                if (err) {
                  setError(err);
                  setConfirming(false);
                }
              }}
            >
              {busy ? <Spinner size={11} /> : "Remove"}
            </button>
            <button type="button" className="btn btn--ghost btn--xs" onClick={() => setConfirming(false)}>
              Cancel
            </button>
          </div>
        )}
      </div>
      {!confirming && (
        <div className="doc-row__actions">
          <button type="button" className="icon-btn icon-btn--sm" aria-label={`View ${doc.originalName}`} title="View source" onClick={onOpen}>
            <Eye size={14} aria-hidden />
          </button>
          <button
            type="button"
            className="icon-btn icon-btn--sm icon-btn--danger"
            aria-label={`Remove ${doc.originalName}`}
            title="Remove"
            onClick={() => {
              setError(null);
              setConfirming(true);
            }}
          >
            <Trash2 size={14} aria-hidden />
          </button>
        </div>
      )}
    </li>
  );
}
