import type { UploadItem } from "../../state/useWorkbench";
import { fileExtension, formatBytes } from "../../lib/format";
import { EXTENSION_TO_FORMAT } from "@docbench/shared";
import { FileTile } from "../ui/FileTile";

/** A file on its way in: progress while bytes are sent, then an indeterminate bar while the server reads it. */
export function UploadRow({ item }: { item: UploadItem }) {
  const pct = Math.round(item.progress * 100);
  const format = EXTENSION_TO_FORMAT[fileExtension(item.name)] ?? "unknown";
  const status = item.phase === "sending" ? `Uploading ${pct}%` : "Reading text";
  return (
    <tr className="docs-row is-uploading">
      <td className="docs-col-check" />
      <td className="docs-col-name">
        <div className="docs-name">
          <FileTile format={format} size="sm" />
          <div className="docs-name__text">
            <span className="docs-name__static">{item.name}</span>
            <span className="docs-name__sub num">
              {status} · {formatBytes(item.size)}
            </span>
            <span
              className={`progress${item.phase === "reading" ? " progress--indeterminate" : ""}`}
              role="progressbar"
              aria-label={`Uploading ${item.name}`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={item.phase === "sending" ? pct : undefined}
            >
              <span style={{ width: item.phase === "sending" ? `${pct}%` : undefined }} />
            </span>
          </div>
        </div>
      </td>
      <td className="docs-col-status" colSpan={4}>
        <span className="docs-status">
          <span className="dot dot--info dot--pulse" aria-hidden />
          <span className="num">{status}</span>
        </span>
      </td>
      <td className="docs-col-actions" />
    </tr>
  );
}
