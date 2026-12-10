import type { DocumentSegment, SourceRef } from "@docbench/shared";
import { normalizeForMatch, normalizeText } from "../lib/normalize.js";

export interface CitationInput {
  documentId: string;
  locator: string;
  quote: string;
}

interface IndexedSegment {
  /** Offset of the segment in the document's full (joined) original text. */
  start: number;
  seg: DocumentSegment;
}

interface IndexedDocument {
  name: string;
  normalized: { text: string; map: number[] };
  segments: IndexedSegment[];
}

const trimQuote = (q: string): string =>
  q.trim().replace(/^["'“”‘’]+|["'“”‘’]+$/g, "").replace(/^(\.\.\.|…)\s*|\s*(\.\.\.|…)$/g, "").trim();

const WORD_CHAR = /[\p{L}\p{N}]/u;
const isWordChar = (ch: string | undefined): boolean => ch !== undefined && WORD_CHAR.test(ch);

/** Exact locator for an offset: "line 12" inside a "lines 1–40" block, else the segment's own locator. */
function locatorAt(seg: DocumentSegment, offsetInSegment: number): string {
  const block = /^lines? (\d+)(?:–\d+)?$/.exec(seg.locator);
  if (!block) return seg.locator;
  const newlines = seg.text.slice(0, offsetInSegment).split("\n").length - 1;
  return `line ${Number(block[1]) + newlines}`;
}

/**
 * Every occurrence of `needle` in `haystack` that is not glued to a letter or digit on either side,
 * so "500000" does not match inside "17500000" and "TL-1" does not match inside "TL-12".
 */
function boundedOccurrences(haystack: string, needle: string): number[] {
  const hits: number[] = [];
  const checkStart = isWordChar(needle[0]);
  const checkEnd = isWordChar(needle[needle.length - 1]);
  for (let at = haystack.indexOf(needle); at >= 0; at = haystack.indexOf(needle, at + 1)) {
    if (checkStart && isWordChar(haystack[at - 1])) continue;
    if (checkEnd && isWordChar(haystack[at + needle.length])) continue;
    hits.push(at);
  }
  return hits;
}

/**
 * Checks quotes against the stored full text of each document (whitespace, case and quote-style
 * insensitive, whole tokens only). A verified quote also gets its locator corrected to the true
 * page/line/row. When the quote occurs several times, the occurrence inside (or nearest to) the
 * claimed locator wins.
 */
export class CitationVerifier {
  private readonly docs = new Map<string, IndexedDocument>();

  constructor(documents: Array<{ id: string; name: string; segments: DocumentSegment[] }>) {
    for (const d of documents) {
      const segments: IndexedSegment[] = [];
      let offset = 0;
      for (const seg of d.segments) {
        segments.push({ start: offset, seg });
        offset += seg.text.length + 1;
      }
      const full = d.segments.map((s) => s.text).join("\n");
      this.docs.set(d.id, { name: d.name, normalized: normalizeForMatch(full), segments });
    }
  }

  has(documentId: string): boolean {
    return this.docs.has(documentId);
  }

  verify(source: CitationInput): SourceRef {
    const doc = this.docs.get(source.documentId);
    const base = { documentId: source.documentId, documentName: doc?.name ?? "Unknown document", quote: source.quote };
    const needle = normalizeText(trimQuote(source.quote));
    if (!doc || needle.length < 2) return { ...base, locator: source.locator, verified: false };
    const hits = boundedOccurrences(doc.normalized.text, needle).map((at) => doc.normalized.map[at] ?? 0);
    if (hits.length === 0) return { ...base, locator: source.locator, verified: false };

    const original = this.pickNearest(doc, hits, source.locator);
    const hit = this.segmentAt(doc, original);
    const locator = hit ? locatorAt(hit.seg, original - hit.start) : source.locator;
    return { ...base, locator, verified: true };
  }

  /** Prefer a hit inside the claimed locator's range, then the hit closest to it, else the first. */
  private pickNearest(doc: IndexedDocument, hits: number[], claimed: string): number {
    if (hits.length === 1) return hits[0]!;
    const range = this.rangeOf(doc, claimed);
    if (!range) return hits[0]!;
    const distance = (h: number): number => (h < range.from ? range.from - h : h >= range.to ? h - range.to + 1 : 0);
    return hits.reduce((best, h) => (distance(h) < distance(best) ? h : best));
  }

  /** Original-text offsets [from, to) covered by a locator such as "p.2", "row 5", "line 9" or "lines 1–40". */
  private rangeOf(doc: IndexedDocument, locator: string): { from: number; to: number } | null {
    const wanted = locator.trim().toLowerCase();
    if (!wanted) return null;
    const own = doc.segments.filter((s) => s.seg.locator.toLowerCase() === wanted);
    if (own.length > 0) {
      const last = own[own.length - 1]!;
      return { from: own[0]!.start, to: last.start + last.seg.text.length };
    }
    const line = /^lines? (\d+)(?:\s*[–-]\s*(\d+))?$/.exec(wanted);
    if (!line) return null;
    const first = Number(line[1]);
    const lastLine = line[2] ? Number(line[2]) : first;
    let from = -1;
    let to = -1;
    for (const s of doc.segments) {
      const block = /^lines? (\d+)(?:–(\d+))?$/.exec(s.seg.locator);
      if (!block) continue;
      let n = Number(block[1]);
      let offset = s.start;
      for (const text of s.seg.text.split("\n")) {
        if (n === first && from < 0) from = offset;
        if (n === lastLine) to = offset + text.length;
        offset += text.length + 1;
        n++;
      }
    }
    return from >= 0 && to >= from ? { from, to } : null;
  }

  private segmentAt(doc: IndexedDocument, original: number): IndexedSegment | undefined {
    let hit = doc.segments[0];
    for (const s of doc.segments) {
      if (s.start > original) break;
      hit = s;
    }
    return hit;
  }
}
