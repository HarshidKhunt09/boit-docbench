import { RejectionError } from "../validate.js";
import type { Extractor } from "./types.js";

export const LINES_PER_SEGMENT = 40;

export const extractText: Extractor = async ({ text }) => {
  const source = (text ?? "").replace(/\r\n?/g, "\n");
  if (!/[\p{L}\p{N}]/u.test(source)) throw new RejectionError("NO_TEXT", "The file contains no readable text.");
  const lines = source.split("\n");
  if (lines.at(-1) === "") lines.pop();
  const units = lines.map((line, i) => {
    const block = Math.floor(i / LINES_PER_SEGMENT);
    return { locator: `line ${i + 1}`, segmentKey: `b${block}`, text: line.replace(/\s+$/, "") };
  });
  return { pageCount: 1, units, warnings: [] };
};
