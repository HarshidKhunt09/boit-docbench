import { createWorker, type Worker } from "tesseract.js";
import { logger } from "../../lib/logger.js";
import { RejectionError } from "../validate.js";
import type { Extractor } from "./types.js";

export const MIN_OCR_CONFIDENCE = 40;

export interface OcrResult {
  text: string;
  confidence: number;
}

export interface OcrEngine {
  recognize(image: Buffer): Promise<OcrResult>;
  terminate(): Promise<void>;
}

export class OcrUnavailableError extends Error {}
export class OcrTimeoutError extends Error {}

/** tesseract.js engine: one lazily created worker, reused, with a per-image timeout. */
export function createTesseractEngine(options: { cachePath: string; timeoutMs: number }): OcrEngine {
  let worker: Promise<Worker> | null = null;
  let queue: Promise<unknown> = Promise.resolve();

  const getWorker = (): Promise<Worker> => {
    worker ??= createWorker("eng", 1, {
      cachePath: options.cachePath,
      errorHandler: (err: unknown) => logger.warn("tesseract worker error", { error: String(err) }),
    }).catch((err: unknown) => {
      worker = null;
      throw new OcrUnavailableError(String(err));
    });
    return worker;
  };

  const reset = async (): Promise<void> => {
    const w = worker;
    worker = null;
    if (w) await w.then((x) => x.terminate()).catch(() => undefined);
  };

  const run = async (image: Buffer): Promise<OcrResult> => {
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new OcrTimeoutError("OCR timed out")), options.timeoutMs);
    });
    try {
      const w = await Promise.race([getWorker(), timeout]);
      const { data } = await Promise.race([w.recognize(image), timeout]);
      return { text: data.text, confidence: data.confidence };
    } catch (err) {
      await reset();
      throw err;
    } finally {
      clearTimeout(timer);
    }
  };

  return {
    recognize(image) {
      // one image at a time on the shared worker
      const job = queue.then(() => run(image));
      queue = job.catch(() => undefined);
      return job;
    },
    terminate: reset,
  };
}

export function createImageExtractor(ocr: OcrEngine): Extractor {
  return async ({ buffer }) => {
    let result: OcrResult;
    try {
      result = await ocr.recognize(buffer);
    } catch (err) {
      if (err instanceof OcrTimeoutError) {
        throw new RejectionError("UNREADABLE", "Reading text from the image took too long. Try a smaller or clearer image.");
      }
      if (err instanceof OcrUnavailableError) {
        throw new RejectionError(
          "UNREADABLE",
          "Text recognition is unavailable right now (OCR language data could not be loaded). Try again later, or upload a PDF or text version.",
        );
      }
      throw new RejectionError("UNREADABLE", "The image could not be decoded. It may be corrupted.");
    }
    const lines = result.text
      .split(/\r?\n/)
      .map((l) => l.replace(/\s+/g, " ").trim())
      .filter((l) => l.length > 0);
    const alnum = lines.join("").replace(/[^\p{L}\p{N}]/gu, "").length;
    if (alnum < 3 || result.confidence < MIN_OCR_CONFIDENCE) {
      throw new RejectionError(
        "NO_TEXT",
        alnum < 3
          ? "No readable text was found in the image."
          : `The image text could not be read reliably (OCR confidence ${Math.round(result.confidence)}%).`,
      );
    }
    const warnings = result.confidence < 70 ? [`OCR confidence is low (${Math.round(result.confidence)}%); check quotes against the image.`] : [];
    return {
      pageCount: 1,
      units: lines.map((text) => ({ locator: "ocr", segmentKey: "ocr", text })),
      warnings,
    };
  };
}
