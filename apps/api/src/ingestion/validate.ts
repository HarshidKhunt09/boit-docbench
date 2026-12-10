import path from "node:path";
import { fileTypeFromBuffer } from "file-type";
import { EXTENSION_TO_FORMAT, type DocumentFormat, type RejectionCode } from "@docbench/shared";

export const MAX_NAME_LENGTH = 120;

const BINARY_FORMATS: Partial<Record<DocumentFormat, { mime: string; label: string }>> = {
  pdf: { mime: "application/pdf", label: "PDF" },
  png: { mime: "image/png", label: "PNG image" },
  jpg: { mime: "image/jpeg", label: "JPEG image" },
};
const TEXT_MIME: Partial<Record<DocumentFormat, string>> = { txt: "text/plain", md: "text/markdown", csv: "text/csv" };

/** Thrown by any ingestion step; becomes a per-file rejection, never a failed batch. */
export class RejectionError extends Error {
  constructor(readonly code: RejectionCode, message: string) {
    super(message);
    this.name = "RejectionError";
  }
}

/**
 * Make an uploaded filename safe to display: decode percent-escapes, drop any path,
 * strip control and reserved characters, cap the length (keeping the extension).
 */
export function sanitizeFileName(raw: string): string {
  let name = raw;
  for (let i = 0; i < 2; i++) {
    try {
      const decoded = decodeURIComponent(name);
      if (decoded === name) break;
      name = decoded;
    } catch {
      break;
    }
  }
  name = name.replaceAll("\\", "/");
  name = name.slice(name.lastIndexOf("/") + 1);
  name = name
    .normalize("NFC")
    .replace(/[\u0000-\u001f\u007f-\u009f]/g, "")
    .replace(/[<>:"|?*]/g, "_")
    .replace(/^[.\s]+/, "")
    .trim();
  if (name.length > MAX_NAME_LENGTH) {
    const ext = path.extname(name).slice(0, 10);
    name = name.slice(0, MAX_NAME_LENGTH - ext.length) + ext;
  }
  return name || "unnamed-file";
}

export interface ValidatedFile {
  format: DocumentFormat;
  mimeType: string;
  /** Decoded text for txt/md/csv (BOM stripped); null for binary formats. */
  text: string | null;
}

const formatMb = (bytes: number): string => `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

function looksLikeText(buf: Buffer): boolean {
  if (buf.includes(0)) return false;
  try {
    new TextDecoder("utf-8", { fatal: true }).decode(buf.subarray(0, 4096));
    return true;
  } catch {
    // a multi-byte char cut at the 4 KB boundary is fine; anything else is not text
    try {
      new TextDecoder("utf-8", { fatal: true }).decode(buf);
      return true;
    } catch {
      return false;
    }
  }
}

/**
 * Size, empty, allow-list, magic bytes and encoding checks. Throws RejectionError.
 * `sizeBytes` is the real upload size (the buffer is empty when the file was over the limit).
 */
export async function validateFile(
  fileName: string,
  buffer: Buffer,
  sizeBytes: number,
  maxFileBytes: number,
): Promise<ValidatedFile> {
  if (sizeBytes === 0) throw new RejectionError("EMPTY_FILE", "The file is empty (0 bytes).");
  if (sizeBytes > maxFileBytes) {
    throw new RejectionError(
      "FILE_TOO_LARGE",
      `The file is ${formatMb(sizeBytes)}; the limit is ${formatMb(maxFileBytes).replace(".0", "")} per file.`,
    );
  }

  const ext = path.extname(fileName).toLowerCase();
  const format = EXTENSION_TO_FORMAT[ext];
  if (!format) {
    throw new RejectionError(
      "UNSUPPORTED_TYPE",
      `${ext ? `"${ext}" files are` : "Files without an extension are"} not supported. Upload PDF, TXT, MD, CSV, PNG or JPG.`,
    );
  }

  const detected = await fileTypeFromBuffer(buffer);
  const binary = BINARY_FORMATS[format];
  if (binary) {
    if (detected?.mime !== binary.mime) {
      const actual = detected ? `a ${detected.ext.toUpperCase()} file` : looksLikeText(buffer) ? "plain text" : "unrecognised binary data";
      throw new RejectionError(
        "TYPE_MISMATCH",
        `The file is named ${ext} but its content is not a ${binary.label} (it looks like ${actual}).`,
      );
    }
    return { format, mimeType: binary.mime, text: null };
  }

  if (detected) {
    throw new RejectionError(
      "TYPE_MISMATCH",
      `The file is named ${ext} but its content is a ${detected.ext.toUpperCase()} file, not text.`,
    );
  }
  if (buffer.includes(0)) {
    throw new RejectionError("TYPE_MISMATCH", `The file is named ${ext} but contains binary data, not text.`);
  }
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(buffer);
  } catch {
    throw new RejectionError("TYPE_MISMATCH", `The file is named ${ext} but is not valid UTF-8 text.`);
  }
  return { format, mimeType: TEXT_MIME[format] ?? "text/plain", text: text.replace(/^﻿/, "") };
}
