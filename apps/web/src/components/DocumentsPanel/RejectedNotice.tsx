import { useId, useState } from "react";
import { AlertTriangle, ChevronDown, X } from "lucide-react";
import type { RejectedItem } from "../../state/useWorkbench";
import { REJECTION_TITLE, plural, rejectionDetail } from "../../lib/format";

/** Files the upload refused: one amber line at the foot of the documents card, details on demand. */
export function RejectedNotice({
  items,
  onDismiss,
}: {
  items: readonly RejectedItem[];
  onDismiss: (key: string | "all") => void;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  if (items.length === 0) return null;
  return (
    <div className="rejected" aria-live="polite">
      <div className="rejected__bar">
        <AlertTriangle size={16} strokeWidth={1.75} className="rejected__icon" aria-hidden />
        <p className="rejected__summary">
          {items.length === 1 ? "1 file couldn't be used" : `${plural(items.length, "file")} couldn't be used`}
        </p>
        <button
          type="button"
          className="rejected__toggle"
          aria-expanded={open}
          aria-controls={`${id}-list`}
          onClick={() => setOpen((o) => !o)}
        >
          {open ? "Hide details" : "View details"}
          <ChevronDown size={16} strokeWidth={1.75} aria-hidden className="rejected__chevron" />
        </button>
        <button type="button" className="rejected__clear" onClick={() => onDismiss("all")}>
          Clear
        </button>
      </div>
      {open && (
        <ul className="rejected__list" id={`${id}-list`}>
          {items.map((r) => (
            <li key={r.key} className="rejected__item">
              <div className="rejected__text">
                <p className="rejected__head">
                  <span className="rejected__name">{r.fileName}</span>
                  <span className="tag tag--amber">{REJECTION_TITLE[r.code]}</span>
                </p>
                <p className="rejected__detail">{rejectionDetail(r.code, r.message)}</p>
              </div>
              <button
                type="button"
                className="icon-btn icon-btn--sm"
                aria-label={`Dismiss ${r.fileName}`}
                title="Dismiss"
                onClick={() => onDismiss(r.key)}
              >
                <X size={16} strokeWidth={1.75} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
