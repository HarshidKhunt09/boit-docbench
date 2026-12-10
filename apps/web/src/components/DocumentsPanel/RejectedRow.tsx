import { X } from "lucide-react";
import type { RejectedItem } from "../../state/useWorkbench";
import { REJECTION_TITLE, rejectionDetail } from "../../lib/format";

export function RejectedRow({ item, onDismiss }: { item: RejectedItem; onDismiss: () => void }) {
  const detail = rejectionDetail(item.code, item.message);
  return (
    <li className="doc-row rejected-row">
      <div className="doc-row__main">
        <span className="doc-row__name doc-row__name--static" title={item.fileName}>
          {item.fileName}
        </span>
        <span className="tag tag--red rejected-row__tag">{REJECTION_TITLE[item.code]}</span>
        {detail && (
          <p className="rejected-row__detail" title={detail}>
            {detail}
          </p>
        )}
      </div>
      <button type="button" className="icon-btn icon-btn--sm" aria-label={`Dismiss ${item.fileName}`} title="Dismiss" onClick={onDismiss}>
        <X size={16} strokeWidth={1.75} aria-hidden />
      </button>
    </li>
  );
}
