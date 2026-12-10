import { useState } from "react";
import { AlertTriangle, Eye, Trash2 } from "lucide-react";
import type { DocumentSummary } from "@docbench/shared";
import { FORMAT_LABEL, documentLength, formatBytes, formatRelative, plural } from "../../lib/format";
import { FileTile } from "../ui/FileTile";
import { Spinner } from "../ui/Spinner";

/** One document in the documents table. Remove asks for an inline confirmation first. */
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
  const length = documentLength(doc);
  const size = formatBytes(doc.sizeBytes);

  return (
    <tr className={`docs-row${checked ? " is-checked" : ""}${active ? " is-active" : ""}${confirming ? " is-confirming" : ""}`}>
      <td className="docs-col-check">
        <input
          type="checkbox"
          className="checkbox"
          checked={checked}
          onChange={onToggle}
          aria-label={`Include ${doc.originalName} in analysis`}
        />
      </td>
      <td className="docs-col-name">
        <div className="docs-name">
          <FileTile format={doc.format} size="sm" />
          <div className="docs-name__text">
            <button type="button" className="docs-name__btn" onClick={onOpen} title={doc.originalName}>
              {doc.originalName}
            </button>
            <span className="docs-name__sub num">
              {FORMAT_LABEL[doc.format]} · {length} · {size}
            </span>
            {doc.warnings.length > 0 && (
              <span className="docs-name__warn" title={doc.warnings.join("\n")}>
                <AlertTriangle size={12} strokeWidth={2} aria-hidden /> {plural(doc.warnings.length, "extraction note")}
              </span>
            )}
            {error && (
              <span className="docs-name__error" role="alert">
                {error}
              </span>
            )}
            {confirming && (
              <span className="docs-confirm" role="group" aria-label={`Confirm removing ${doc.originalName}`}>
                <span className="docs-confirm__q">Remove from this case?</span>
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
                  {busy ? <Spinner size={12} /> : "Remove"}
                </button>
                <button type="button" className="btn btn--ghost btn--xs" onClick={() => setConfirming(false)}>
                  Cancel
                </button>
              </span>
            )}
          </div>
        </div>
      </td>
      <td className="docs-col-type">
        <span className="fmt">{FORMAT_LABEL[doc.format]}</span>
      </td>
      <td className="docs-col-len num">{length}</td>
      <td className="docs-col-size num">{size}</td>
      <td className="docs-col-added">{formatRelative(doc.createdAt)}</td>
      <td className="docs-col-actions">
        {!confirming && (
          <span className="docs-actions">
            <button type="button" className="icon-btn icon-btn--sm" aria-label={`View ${doc.originalName}`} title="View" onClick={onOpen}>
              <Eye size={16} strokeWidth={1.75} aria-hidden />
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
              <Trash2 size={16} strokeWidth={1.75} aria-hidden />
            </button>
          </span>
        )}
      </td>
    </tr>
  );
}
