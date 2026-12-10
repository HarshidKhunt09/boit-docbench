import { X } from "lucide-react";
import type { RejectedItem } from "../../state/useWorkbench";
import type { DocumentFormat } from "@docbench/shared";
import { REJECTION_TITLE, fileExtension, rejectionDetail } from "../../lib/format";
import { FileTile } from "../ui/FileTile";

const EXT_FORMAT: Record<string, DocumentFormat> = {
  ".pdf": "pdf",
  ".txt": "txt",
  ".md": "md",
  ".markdown": "md",
  ".csv": "csv",
  ".png": "png",
  ".jpg": "jpg",
  ".jpeg": "jpg",
};

export function RejectedRow({ item, onDismiss }: { item: RejectedItem; onDismiss: () => void }) {
  const detail = rejectionDetail(item.code, item.message);
  return (
    <li className="doc-row rejected-row">
      <span className="rejected-row__x" aria-hidden>
        <X size={12} strokeWidth={2.5} />
      </span>
      <FileTile format={EXT_FORMAT[fileExtension(item.fileName)] ?? "unknown"} />
      <div className="doc-row__main">
        <span className="doc-row__name doc-row__name--static" title={item.fileName}>
          {item.fileName}
        </span>
        <div className="doc-row__meta">
          <span className="doc-row__status rejected-row__label">
            <span className="dot dot--red" aria-hidden /> {REJECTION_TITLE[item.code]}
          </span>
        </div>
        <p className="rejected-row__detail" title={detail}>
          {detail}
        </p>
      </div>
      <button type="button" className="icon-btn icon-btn--sm" aria-label={`Dismiss ${item.fileName}`} title="Dismiss" onClick={onDismiss}>
        <X size={14} aria-hidden />
      </button>
    </li>
  );
}
