import type { DocumentFormat } from "@docbench/shared";
import { FORMAT_LABEL } from "../../lib/format";

export function FormatBadge({ format }: { format: DocumentFormat }) {
  return <span className={`fmt fmt--${format}`}>{FORMAT_LABEL[format]}</span>;
}
