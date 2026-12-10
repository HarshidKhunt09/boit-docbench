import { useState } from "react";
import { AlertTriangle, Trash2 } from "lucide-react";
import type { DocumentSummary } from "@docbench/shared";
import { documentShape, formatNumber, plural } from "../../lib/format";
import { FormatBadge } from "../ui/FormatBadge";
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
  const id = `doc-${doc.id}`;

  return (
    <li className={`doc-row${active ? " doc-row--active" : ""}${checked ? " doc-row--checked" : ""}`}>
      <input id={id} type="checkbox" className="checkbox" checked={checked} onChange={onToggle} aria-label={`Include ${doc.originalName}`} />
      <div className="doc-row__main">
        <button type="button" className="doc-row__name" onClick={onOpen} title={`${doc.originalName} — open in source viewer`}>
          {doc.originalName}
        </button>
        <div className="doc-row__meta">
          <FormatBadge format={doc.format} />
          {shape && <span>{shape}</span>}
          <span className="num">{formatNumber(doc.charCount)} chars</span>
          {doc.warnings.length > 0 && (
            <span className="doc-row__warn" title={doc.warnings.join("\n")}>
              <AlertTriangle size={11} aria-hidden /> {plural(doc.warnings.length, "warning")}
            </span>
          )}
        </div>
        {error && <p className="doc-row__error" role="alert">{error}</p>}
      </div>
      {confirming ? (
        <div className="doc-row__confirm">
          <button
            type="button"
            className="btn btn--danger btn--xs"
            disabled={busy}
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
            {busy ? <Spinner size={11} /> : "Delete"}
          </button>
          <button type="button" className="btn btn--ghost btn--xs" onClick={() => setConfirming(false)}>
            Cancel
          </button>
        </div>
      ) : (
        <button
          type="button"
          className="icon-btn doc-row__delete"
          aria-label={`Delete ${doc.originalName}`}
          title="Delete document"
          onClick={() => {
            setError(null);
            setConfirming(true);
          }}
        >
          <Trash2 size={14} aria-hidden />
        </button>
      )}
    </li>
  );
}
