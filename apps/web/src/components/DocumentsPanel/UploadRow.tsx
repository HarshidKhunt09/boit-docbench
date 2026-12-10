import type { UploadItem } from "../../state/useWorkbench";
import { formatBytes } from "../../lib/format";
import { Spinner } from "../ui/Spinner";

export function UploadRow({ item }: { item: UploadItem }) {
  const pct = Math.round(item.progress * 100);
  return (
    <li className="doc-row doc-row--uploading">
      <Spinner size={14} />
      <div className="doc-row__main">
        <span className="doc-row__name doc-row__name--static" title={item.name}>
          {item.name}
        </span>
        <div className="doc-row__meta">
          <span>{item.phase === "sending" ? `Uploading · ${pct}%` : "Reading…"}</span>
          <span className="num">{formatBytes(item.size)}</span>
        </div>
        <div
          className={`progress${item.phase === "reading" ? " progress--indeterminate" : ""}`}
          role="progressbar"
          aria-label={`Uploading ${item.name}`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={item.phase === "sending" ? pct : undefined}
        >
          <span style={{ width: item.phase === "sending" ? `${pct}%` : undefined }} />
        </div>
      </div>
    </li>
  );
}
