import type { UploadItem } from "../../state/useWorkbench";
import { fileExtension, formatBytes } from "../../lib/format";
import { EXTENSION_TO_FORMAT } from "@docbench/shared";
import { FileTile } from "../ui/FileTile";

export function UploadRow({ item }: { item: UploadItem }) {
  const pct = Math.round(item.progress * 100);
  const format = EXTENSION_TO_FORMAT[fileExtension(item.name)] ?? "unknown";
  return (
    <li className="doc-row is-uploading">
      <span className="checkbox-placeholder" aria-hidden />
      <FileTile format={format} />
      <div className="doc-row__main">
        <span className="doc-row__name doc-row__name--static" title={item.name}>
          {item.name}
        </span>
        <div className="doc-row__meta">
          <span className="doc-row__status">
            <span className="dot dot--teal dot--pulse" aria-hidden />
            {item.phase === "sending" ? `Uploading ${pct}%` : "Reading…"}
          </span>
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
