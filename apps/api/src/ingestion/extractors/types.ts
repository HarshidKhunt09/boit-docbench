import type { DocumentFormat } from "@docbench/shared";

/** The smallest located piece of text: a PDF line (p.N), a text line (line N), a CSV row (row N), an OCR line. */
export interface TextUnit {
  locator: string;
  text: string;
  /** Which segment the unit belongs to (page number, 40-line block, row). */
  segmentKey: string;
}

export interface ExtractionResult {
  pageCount: number;
  units: TextUnit[];
  warnings: string[];
}

export interface ExtractInput {
  format: DocumentFormat;
  buffer: Buffer;
  /** Decoded text for text formats. */
  text: string | null;
}

export type Extractor = (input: ExtractInput) => Promise<ExtractionResult>;
