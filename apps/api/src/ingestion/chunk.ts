import type { DocumentSegment } from "@docbench/shared";
import type { StoredChunk } from "../db/repositories.js";
import type { TextUnit } from "./extractors/types.js";

export const CHUNK_TARGET_CHARS = 2000;

/** "line 3" + "line 9" -> "lines 3–9"; "p.1" + "p.2" -> "p.1–2"; identical -> single locator. */
export function formatLocatorRange(start: string, end: string): string {
  if (start === end) return start;
  const a = /^(line|row) (\d+)$/.exec(start);
  const b = /^(line|row) (\d+)$/.exec(end);
  if (a && b && a[1] === b[1]) return `${a[1]}s ${a[2]}–${b[2]}`;
  const pa = /^p\.(\d+)$/.exec(start);
  const pb = /^p\.(\d+)$/.exec(end);
  if (pa && pb) return `p.${pa[1]}–${pb[1]}`;
  return `${start}–${end}`;
}

/** Group units into display segments (page, 40-line block, CSV row, OCR text). */
export function buildSegments(units: TextUnit[]): DocumentSegment[] {
  const segments: DocumentSegment[] = [];
  let current: { key: string; first: string; last: string; lines: string[] } | null = null;
  const flush = (): void => {
    if (current) segments.push({ seq: segments.length, locator: formatLocatorRange(current.first, current.last), text: current.lines.join("\n") });
  };
  for (const u of units) {
    if (!current || current.key !== u.segmentKey) {
      flush();
      current = { key: u.segmentKey, first: u.locator, last: u.locator, lines: [] };
    }
    current.last = u.locator;
    current.lines.push(u.text);
  }
  flush();
  return segments;
}

/** Split units into ~2,000-char chunks; each chunk keeps its first and last locator. */
export function buildChunks(units: TextUnit[], target = CHUNK_TARGET_CHARS): StoredChunk[] {
  const chunks: StoredChunk[] = [];
  let lines: string[] = [];
  let size = 0;
  let start = "";
  let end = "";
  const flush = (): void => {
    const text = lines.join("\n");
    if (text.trim()) chunks.push({ seq: chunks.length, locatorStart: start, locatorEnd: end, text });
    lines = [];
    size = 0;
  };
  for (const u of units) {
    // a single over-long unit is split into target-sized pieces
    const pieces = u.text.length > target ? u.text.match(new RegExp(`[\\s\\S]{1,${target}}`, "g")) ?? [] : [u.text];
    for (const piece of pieces) {
      if (size > 0 && size + piece.length + 1 > target) flush();
      if (lines.length === 0) start = u.locator;
      lines.push(piece);
      size += piece.length + 1;
      end = u.locator;
    }
  }
  flush();
  return chunks;
}
