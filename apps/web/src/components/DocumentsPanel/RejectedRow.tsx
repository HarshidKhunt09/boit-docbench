import { X } from "lucide-react";
import type { RejectedItem } from "../../state/useWorkbench";
import { REJECTION_TEXT } from "../../lib/format";

export function RejectedRow({ item, onDismiss }: { item: RejectedItem; onDismiss: () => void }) {
  const human = REJECTION_TEXT[item.code];
  const extra = item.message && item.message.trim() !== human ? item.message : null;
  return (
    <li className="rejected-row">
      <span className="rejected-row__x" aria-hidden>
        <X size={12} strokeWidth={2.5} />
      </span>
      <div className="doc-row__main">
        <span className="doc-row__name doc-row__name--static" title={item.fileName}>
          {item.fileName}
        </span>
        <p className="rejected-row__reason">{human}</p>
        {extra && <p className="rejected-row__detail">{extra}</p>}
      </div>
      <button type="button" className="icon-btn icon-btn--sm" aria-label={`Dismiss ${item.fileName}`} title="Dismiss" onClick={onDismiss}>
        <X size={14} aria-hidden />
      </button>
    </li>
  );
}
