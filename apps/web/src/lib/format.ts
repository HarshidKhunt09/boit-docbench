import type {
  ComparisonStatus,
  DocumentFormat,
  DocumentSummary,
  FindingCategory,
  FindingKind,
  ProviderName,
  RejectionCode,
  Severity,
} from "@docbench/shared";

/** Shorten a file name in the middle, keeping the start and the extension. */
export function truncateMiddle(name: string, max = 30): string {
  if (name.length <= max) return name;
  const dot = name.lastIndexOf(".");
  const ext = dot > 0 && name.length - dot <= 6 ? name.slice(dot) : "";
  const base = ext ? name.slice(0, dot) : name;
  const keep = max - ext.length - 1;
  if (keep < 6) return `${name.slice(0, max - 1)}…`;
  const head = Math.ceil(keep * 0.65);
  const tail = keep - head;
  return `${base.slice(0, head)}…${tail > 0 ? base.slice(-tail) : ""}${ext}`;
}

/** Grouping for UI counters (chars, rows, pages, chunks): always 1,234,567. Amounts quoted from documents are shown verbatim. */
const numberFmt = new Intl.NumberFormat("en-US");
export function formatNumber(n: number): string {
  return numberFmt.format(n);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms} ms`;
  const s = ms / 1000;
  if (s < 60) return `${s.toFixed(s < 10 ? 1 : 0)} s`;
  const m = Math.floor(s / 60);
  return `${m} min ${Math.round(s % 60)} s`;
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatRelative(iso: string, now = Date.now()): string {
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return iso;
  const diff = Math.max(0, now - t) / 1000;
  if (diff < 45) return "just now";
  if (diff < 3600) return `${Math.round(diff / 60)} min ago`;
  if (diff < 86400) return `${Math.round(diff / 3600)} h ago`;
  return formatDateTime(iso);
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${formatNumber(n)} ${n === 1 ? one : many}`;
}

export const FORMAT_LABEL: Record<DocumentFormat, string> = {
  pdf: "PDF",
  txt: "TXT",
  md: "MD",
  csv: "CSV",
  png: "PNG",
  jpg: "JPG",
};

/** Short structural description: "2 pages" for PDFs, "OCR" for images. */
export function documentShape(doc: Pick<DocumentSummary, "format" | "pageCount">): string | null {
  switch (doc.format) {
    case "pdf":
      return plural(doc.pageCount, "page");
    case "png":
    case "jpg":
      return "OCR";
    default:
      return null;
  }
}

/** Length column of the documents table: pages for PDFs, extracted characters for everything else. */
export function documentLength(doc: Pick<DocumentSummary, "format" | "pageCount" | "charCount">): string {
  return doc.format === "pdf" ? plural(doc.pageCount, "page") : `${formatNumber(doc.charCount)} chars`;
}

export const SEVERITY_LABEL: Record<Severity, string> = {
  high: "High",
  medium: "Medium",
  low: "Low",
  info: "Info",
};

export const SEVERITY_ORDER: Record<Severity, number> = { high: 0, medium: 1, low: 2, info: 3 };

export const CATEGORY_LABEL: Record<FindingCategory, string> = {
  discrepancy: "Discrepancy",
  missing: "Missing",
  risk: "Risk",
  insight: "Insight",
  match: "Match",
};

export const KIND_LABEL: Record<FindingKind, string> = {
  extracted_fact: "Fact",
  ai_interpretation: "Interpretation",
};

export const STATUS_LABEL: Record<ComparisonStatus, string> = {
  match: "Match",
  mismatch: "Mismatch",
  partial: "Partial",
  single_source: "Single source",
};

/** User-facing name of the analyst that produced a result (model ids are deliberately not shown). */
export function providerLabel(provider: ProviderName): string {
  return provider === "openai" ? "AI analysis" : "Offline analyst";
}

/** Short label per rejection code, shown next to the file name. */
export const REJECTION_TITLE: Record<RejectionCode, string> = {
  EMPTY_FILE: "Empty file",
  FILE_TOO_LARGE: "Too large",
  TOO_MANY_FILES: "Too many files",
  UNSUPPORTED_TYPE: "Not supported",
  TYPE_MISMATCH: "Wrong file type",
  UNREADABLE: "Damaged file",
  NO_TEXT: "No readable text",
};

/**
 * Fallback detail per rejection code, shown under the short title only when the
 * server sends no message. Worded so it never repeats the title.
 */
export const REJECTION_TEXT: Record<RejectionCode, string> = {
  EMPTY_FILE: "The file has 0 bytes.",
  FILE_TOO_LARGE: "It is over the upload size limit.",
  TOO_MANY_FILES: "This upload had more files than allowed at once.",
  UNSUPPORTED_TYPE: "Use PDF, TXT, MD, CSV, PNG or JPG.",
  TYPE_MISMATCH: "Its contents don't match its extension.",
  UNREADABLE: "It could not be opened or parsed.",
  NO_TEXT: "There was no text to analyse in it.",
};

/** One detail line for a rejected file: the server's specific message, else the fallback. */
export function rejectionDetail(code: RejectionCode, message: string | null | undefined): string {
  const m = message?.trim();
  if (!m) return REJECTION_TEXT[code];
  // Never echo the short title as the detail.
  const norm = (t: string) => t.toLowerCase().replace(/[^a-z]/g, "");
  return norm(m) === norm(REJECTION_TITLE[code]) ? REJECTION_TEXT[code] : m;
}

export function fileExtension(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot >= 0 ? name.slice(dot).toLowerCase() : "";
}

export const SEVERITIES_SORTED: readonly Severity[] = ["high", "medium", "low", "info"];
