/**
 * Locate a cited quote inside a document's text, tolerating differences in
 * Unicode form, whitespace, letter case, quote and dash styles, and wrapping
 * quotes or ellipses on the cited text. Returns offsets into the ORIGINAL text
 * so the caller can wrap that exact slice in <mark>.
 */

export interface TextRange {
  start: number;
  /** Exclusive. */
  end: number;
}

const QUOTE_SINGLE = /[‘’‚‛′`´]/;
const QUOTE_DOUBLE = /[“”„‟″«»]/;
const DASHES = /[‐‑‒–—―−﹘﹣－]/;
/** Characters with no visible width that should never affect matching. */
const INVISIBLE = /[­​‌‍⁠﻿]/;
const COMBINING = /\p{M}/u;
const ALNUM = /[\p{L}\p{N}]/u;

/**
 * Fold one source character to its comparable form (possibly empty or several
 * chars): compatibility decomposition (NFKD, so "ﬁ" -> "fi", "…" -> "...",
 * full-width digits -> ASCII), accents dropped, quotes and dashes unified,
 * lower-cased.
 */
function foldChar(ch: string): string {
  if (INVISIBLE.test(ch)) return "";
  let out = "";
  for (const c of ch.normalize("NFKD")) {
    if (COMBINING.test(c)) continue;
    if (QUOTE_SINGLE.test(c)) out += "'";
    else if (QUOTE_DOUBLE.test(c)) out += '"';
    else if (DASHES.test(c)) out += "-";
    else out += c.toLowerCase();
  }
  return out;
}

interface Normalised {
  text: string;
  /** For each index in `text`, the index of the originating char in the source. */
  map: number[];
}

/** Fold characters and collapse whitespace runs to one space, keeping an index map back to the source. */
export function normaliseWithMap(source: string): Normalised {
  let text = "";
  const map: number[] = [];
  let pendingSpace = -1;
  // Iterate by code point so astral characters stay intact.
  let i = 0;
  for (const raw of source) {
    const folded = foldChar(raw);
    for (const ch of folded) {
      if (/\s/.test(ch)) {
        if (pendingSpace < 0) pendingSpace = i;
        continue;
      }
      if (pendingSpace >= 0 && text.length > 0) {
        text += " ";
        map.push(pendingSpace);
      }
      pendingSpace = -1;
      text += ch;
      map.push(i);
    }
    i += raw.length;
  }
  return { text, map };
}

/**
 * Normalise a cited quote for searching. Besides the character folding, strip
 * quote marks and ellipses that wrap the citation ("…net profit of 12 L…").
 */
export function normaliseQuote(quote: string): string {
  let text = normaliseWithMap(quote).text;
  let prev;
  do {
    prev = text;
    text = text
      .replace(/^(?:\.{3,}|['"\s])+/, "")
      .replace(/(?:\.{3,}|['"\s])+$/, "");
  } while (text !== prev);
  return text;
}

/** Search candidates: the quote as cited, then with wrapping quotes/ellipses stripped. */
function needles(quote: string): string[] {
  const full = normaliseWithMap(quote).text;
  const stripped = normaliseQuote(quote);
  return [...new Set([full, stripped])].filter((n) => n.length > 0);
}

const isAlnum = (ch: string | undefined) => ch !== undefined && ALNUM.test(ch);

/** All start offsets of `needle` in `hay` that sit on token boundaries. */
function boundaryMatches(hay: string, needle: string): number[] {
  const out: number[] = [];
  const checkStart = isAlnum(needle[0]);
  const checkEnd = isAlnum(needle[needle.length - 1]);
  let at = hay.indexOf(needle);
  while (at >= 0) {
    const okStart = !checkStart || !isAlnum(hay[at - 1]);
    const okEnd = !checkEnd || !isAlnum(hay[at + needle.length]);
    if (okStart && okEnd) out.push(at);
    at = hay.indexOf(needle, at + 1);
  }
  return out;
}

function toRange(hay: Normalised, at: number, length: number): TextRange | null {
  const start = hay.map[at];
  const last = hay.map[at + length - 1];
  if (start === undefined || last === undefined) return null;
  return { start, end: last + 1 };
}

/** Find `quote` in `text` (first boundary-respecting match). Returns null when the quote is empty or not present. */
export function findQuoteRange(text: string, quote: string): TextRange | null {
  const hay = normaliseWithMap(text);
  for (const needle of needles(quote)) {
    const at = boundaryMatches(hay.text, needle)[0];
    if (at !== undefined) return toRange(hay, at, needle.length);
  }
  return null;
}

export interface TextPart {
  text: string;
  highlighted: boolean;
}

/** Split text into plain / highlighted parts for rendering. */
export function splitByRange(text: string, range: TextRange | null | undefined): TextPart[] {
  if (!range || range.start >= range.end) return [{ text, highlighted: false }];
  const parts: TextPart[] = [];
  if (range.start > 0) parts.push({ text: text.slice(0, range.start), highlighted: false });
  parts.push({ text: text.slice(range.start, range.end), highlighted: true });
  if (range.end < text.length) parts.push({ text: text.slice(range.end), highlighted: false });
  return parts;
}

/* ------------------------------------------------------------------ */
/* Locators                                                            */
/* ------------------------------------------------------------------ */

interface ParsedLocator {
  kind: "line" | "row" | "page";
  from: number;
  to: number;
}

/** Parse "line 4", "lines 3–9", "row 5", "rows 2-5", "p.2", "p.1–2", "page 3". */
export function parseLocator(locator: string): ParsedLocator | null {
  const m = /^(lines?|rows?|p\.?|pages?)\s*(\d+)(?:\s*[-‐-―−]\s*(\d+))?$/i.exec(locator.trim());
  if (!m) return null;
  const word = (m[1] ?? "").toLowerCase();
  const kind = word.startsWith("line") ? "line" : word.startsWith("row") ? "row" : "page";
  const from = Number(m[2]);
  const to = m[3] ? Number(m[3]) : from;
  return { kind, from: Math.min(from, to), to: Math.max(from, to) };
}

/** Indexes of the segments a cited locator points into ("line 12" -> the "lines 1–40" segment). */
export function preferredSegments(segments: readonly SegmentLike[], locator: string | undefined): number[] {
  if (!locator?.trim()) return [];
  const wanted = parseLocator(locator);
  const exact = locator.trim().toLowerCase();
  const out: number[] = [];
  segments.forEach((seg, i) => {
    if (seg.locator.trim().toLowerCase() === exact) {
      out.push(i);
      return;
    }
    if (!wanted) return;
    const own = parseLocator(seg.locator);
    if (own && own.kind === wanted.kind && own.from <= wanted.to && wanted.from <= own.to) out.push(i);
  });
  return out;
}

/* ------------------------------------------------------------------ */
/* Whole-document search                                               */
/* ------------------------------------------------------------------ */

interface SegmentLike {
  locator: string;
  text: string;
}

export interface SegmentMatch {
  /** First segment of the match (scroll target). */
  index: number;
  /** Highlight range per segment index; more than one entry when the quote spans a segment boundary. */
  ranges: ReadonlyMap<number, TextRange>;
}

/** Index of the segment containing joined-text offset `pos`. */
function segmentAt(starts: readonly number[], pos: number): number {
  let lo = 0;
  let hi = starts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if ((starts[mid] ?? 0) <= pos) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/**
 * Find where a quote sits in a document made of segments. The whole document is
 * searched as one text (so quotes that cross a segment boundary still match),
 * matches must start and end on token boundaries, and when the quote occurs
 * more than once the occurrence in, or nearest to, the segment named by the
 * cited locator wins.
 */
export function findQuoteInSegments(segments: readonly SegmentLike[], quote: string, locator?: string): SegmentMatch | null {
  const candidates = needles(quote);
  if (candidates.length === 0 || segments.length === 0) return null;

  // Join with a newline (which normalises to a space) and remember where each segment starts.
  const starts: number[] = [];
  let joined = "";
  segments.forEach((seg, i) => {
    if (i > 0) joined += "\n";
    starts.push(joined.length);
    joined += seg.text;
  });
  const hay = normaliseWithMap(joined);
  let needle = "";
  let hits: number[] = [];
  for (const candidate of candidates) {
    hits = boundaryMatches(hay.text, candidate);
    needle = candidate;
    if (hits.length > 0) break;
  }
  if (hits.length === 0) return null;

  const preferred = preferredSegments(segments, locator);
  let best: { first: number; last: number; range: TextRange } | null = null;
  let bestDistance = Infinity;
  for (const at of hits) {
    const range = toRange(hay, at, needle.length);
    if (!range) continue;
    const first = segmentAt(starts, range.start);
    const last = segmentAt(starts, range.end - 1);
    const distance =
      preferred.length === 0
        ? 0
        : Math.min(...preferred.map((p) => (p >= first && p <= last ? 0 : Math.min(Math.abs(p - first), Math.abs(p - last)))));
    if (distance < bestDistance) {
      best = { first, last, range };
      bestDistance = distance;
      if (distance === 0) break;
    }
  }
  if (!best) return null;

  const ranges = new Map<number, TextRange>();
  for (let i = best.first; i <= best.last; i++) {
    const segStart = starts[i] ?? 0;
    const segLength = segments[i]?.text.length ?? 0;
    const start = i === best.first ? best.range.start - segStart : 0;
    const end = i === best.last ? best.range.end - segStart : segLength;
    if (end > start) ranges.set(i, { start, end });
  }
  return { index: best.first, ranges };
}
