import { FileImage, FileSpreadsheet, FileText, FileType2 } from "lucide-react";
import type { DocumentFormat } from "@docbench/shared";
import { FORMAT_LABEL } from "../../lib/format";

/** Square file-type tile: icon plus a tiny format label. */
export function FileTile({ format, size = "md" }: { format: DocumentFormat | "unknown"; size?: "sm" | "md" }) {
  const Icon =
    format === "csv" ? FileSpreadsheet : format === "png" || format === "jpg" ? FileImage : format === "pdf" ? FileType2 : FileText;
  return (
    <span className={`tile tile--${format} tile--${size}`} aria-hidden>
      <Icon size={size === "sm" ? 13 : 15} strokeWidth={1.75} />
      {size === "md" && <span className="tile__label">{format === "unknown" ? "" : FORMAT_LABEL[format]}</span>}
    </span>
  );
}
