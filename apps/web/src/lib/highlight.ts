/**
 * Locate a cited quote inside a document's text, tolerating differences in
 * whitespace, letter case, curly quotes and dash styles. Returns offsets into
 * the ORIGINAL text so the caller can wrap that exact slice in <mark>.
 */

export interface TextRange {
  start: number;
  /** Exclusive. */
  end: number;
}

const CHAR_MAP: Record<string, string> = {
  "‘": "'",
  "’": "'",
  "‚": "'",
  "‛": "'",
  "“": '"',
  "”": '"',
  "„": '"',
  "–": "-",
  "—": "-",
  "−": "-",
  " ": " ",
};

function normaliseChar(ch: string): string {
  return (CHAR_MAP[ch] ?? ch).toLowerCase();
}

interface Normalised {
  text: string;
  /** For each index in `text`, the index of the originating char in the source. */
  map: number[];
}

/** Collapse whitespace runs to one space, lower-case, unify quotes/dashes. Keeps an index map. */
export function normaliseWithMap(source: string): Normalised {
  let text = "";
  const map: number[] = [];
  let pendingSpace = -1;
  for (let i = 0; i < source.length; i++) {
    const raw = source[i] ?? "";
    const ch = normaliseChar(raw);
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
  return { text, map };
}

export function normaliseQuote(quote: string): string {
  return normaliseWithMap(quote).text;
}

/** Find `quote` in `text`. Returns null when the quote is empty or not present. */
export function findQuoteRange(text: string, quote: string): TextRange | null {
  const needle = normaliseQuote(quote);
  if (!needle) return null;
  const hay = normaliseWithMap(text);
  const at = hay.text.indexOf(needle);
  if (at < 0) return null;
  const start = hay.map[at];
  const last = hay.map[at + needle.length - 1];
  if (start === undefined || last === undefined) return null;
  return { start, end: last + 1 };
}

export interface TextPart {
  text: string;
  highlighted: boolean;
}

/** Split text into plain / highlighted parts for rendering. */
export function splitByRange(text: string, range: TextRange | null): TextPart[] {
  if (!range || range.start >= range.end) return [{ text, highlighted: false }];
  const parts: TextPart[] = [];
  if (range.start > 0) parts.push({ text: text.slice(0, range.start), highlighted: false });
  parts.push({ text: text.slice(range.start, range.end), highlighted: true });
  if (range.end < text.length) parts.push({ text: text.slice(range.end), highlighted: false });
  return parts;
}

interface SegmentLike {
  locator: string;
  text: string;
}

export interface SegmentMatch {
  index: number;
  range: TextRange;
}

/**
 * Find the segment that contains a quote. The segment whose locator equals the
 * cited locator is tried first, then every segment in order.
 */
export function findQuoteInSegments(
  segments: readonly SegmentLike[],
  quote: string,
  locator?: string,
): SegmentMatch | null {
  if (locator) {
    const preferred = segments.findIndex((s) => s.locator === locator);
    const seg = preferred >= 0 ? segments[preferred] : undefined;
    if (seg) {
      const range = findQuoteRange(seg.text, quote);
      if (range) return { index: preferred, range };
    }
  }
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    if (!seg) continue;
    const range = findQuoteRange(seg.text, quote);
    if (range) return { index: i, range };
  }
  return null;
}
