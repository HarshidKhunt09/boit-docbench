import type { DocumentFormat } from "@docbench/shared";
import { extractCsv } from "./csv.js";
import { createImageExtractor, type OcrEngine } from "./image.js";
import { extractPdf } from "./pdf.js";
import { extractText } from "./text.js";
import type { Extractor } from "./types.js";

export type ExtractorRegistry = Record<DocumentFormat, Extractor>;

export function createExtractors(ocr: OcrEngine): ExtractorRegistry {
  const image = createImageExtractor(ocr);
  return { pdf: extractPdf, txt: extractText, md: extractText, csv: extractCsv, png: image, jpg: image };
}

export type { ExtractionResult, Extractor, TextUnit } from "./types.js";
export type { OcrEngine } from "./image.js";
