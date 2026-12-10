import { extractText, getDocumentProxy } from "unpdf";
import { RejectionError } from "../validate.js";
import type { ExtractionResult, Extractor } from "./types.js";

export const extractPdf: Extractor = async ({ buffer }) => {
  let pages: string[];
  try {
    const pdf = await getDocumentProxy(new Uint8Array(buffer), { verbosity: 0 });
    try {
      pages = (await extractText(pdf, { mergePages: false })).text;
    } finally {
      // release the parsed document (and its worker-side resources) even when extraction fails
      await pdf.loadingTask.destroy().catch(() => undefined);
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : "";
    if (/password/i.test(message)) {
      throw new RejectionError("UNREADABLE", "The PDF is password-protected. Upload an unlocked copy.");
    }
    throw new RejectionError("UNREADABLE", "The PDF could not be read; it may be corrupted or truncated.");
  }
  const units: ExtractionResult["units"] = [];
  pages.forEach((page, i) => {
    for (const line of page.split(/\r?\n/)) {
      units.push({ locator: `p.${i + 1}`, segmentKey: `p.${i + 1}`, text: line.replace(/\s+$/, "") });
    }
  });
  if (!units.some((u) => /[\p{L}\p{N}]/u.test(u.text))) {
    throw new RejectionError(
      "NO_TEXT",
      "The PDF has no text layer (it may be a scanned image). Upload a text PDF or an image for OCR.",
    );
  }
  return { pageCount: pages.length, units, warnings: [] };
};
