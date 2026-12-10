import { X, XCircle } from "lucide-react";
import type { RejectedItem } from "../../state/useWorkbench";
import { REJECTION_TEXT } from "../../lib/format";

export function RejectedRow({ item, onDismiss }: { item: RejectedItem; onDismiss: () => void }) {
  const human = REJECTION_TEXT[item.code];
  const extra = item.message && item.message.trim() !== human ? item.message : null;
  return (
    <li className="rejected-row">
      <XCircle size={15} className="rejected-row__icon" aria-hidden />
      <div className="doc-row__main">
        <span className="doc-row__name doc-row__name--static" title={item.fileName}>
          {item.fileName}
        </span>
        <p className="rejected-row__reason">
          {human}
          {extra && <span className="rejected-row__detail"> {extra}</span>}
        </p>
        <code className="rejected-row__code">{item.code}</code>
      </div>
      <button type="button" className="icon-btn" aria-label={`Dismiss ${item.fileName}`} title="Dismiss" onClick={onDismiss}>
        <X size={14} aria-hidden />
      </button>
    </li>
  );
}
