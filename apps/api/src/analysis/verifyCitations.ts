import type { DocumentSegment, SourceRef } from "@docbench/shared";
import { normalizeForMatch, normalizeText } from "../lib/normalize.js";

export interface CitationInput {
  documentId: string;
  locator: string;
  quote: string;
}

interface IndexedDocument {
  name: string;
  normalized: { text: string; map: number[] };
  segments: Array<{ start: number; seg: DocumentSegment }>;
}

const trimQuote = (q: string): string =>
  q.trim().replace(/^["'“”‘’]+|["'“”‘’]+$/g, "").replace(/^(\.\.\.|…)\s*|\s*(\.\.\.|…)$/g, "").trim();

/** Exact locator for an offset: "line 12" inside a "lines 1–40" block, else the segment's own locator. */
function locatorAt(seg: DocumentSegment, offsetInSegment: number): string {
  const block = /^lines? (\d+)(?:–\d+)?$/.exec(seg.locator);
  if (!block) return seg.locator;
  const newlines = seg.text.slice(0, offsetInSegment).split("\n").length - 1;
  return `line ${Number(block[1]) + newlines}`;
}

/**
 * Checks quotes against the stored full text of each document (whitespace, case and quote-style
 * insensitive). A verified quote also gets its locator corrected to the true page/line/row.
 */
export class CitationVerifier {
  private readonly docs = new Map<string, IndexedDocument>();

  constructor(documents: Array<{ id: string; name: string; segments: DocumentSegment[] }>) {
    for (const d of documents) {
      const segments: IndexedDocument["segments"] = [];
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
    const at = doc.normalized.text.indexOf(needle);
    if (at < 0) return { ...base, locator: source.locator, verified: false };
    const original = doc.normalized.map[at] ?? 0;
    let hit = doc.segments[0];
    for (const s of doc.segments) {
      if (s.start > original) break;
      hit = s;
    }
    const locator = hit ? locatorAt(hit.seg, original - hit.start) : source.locator;
    return { ...base, locator, verified: true };
  }
}
