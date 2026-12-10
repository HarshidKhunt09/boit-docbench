import type { StoredChunk } from "../db/repositories.js";
import { formatLocatorRange } from "../ingestion/chunk.js";
import { DOMAIN_KEYWORDS, keywordsOf } from "./keywords.js";
import type { ContextSection } from "./providers/types.js";

export interface SelectedContext {
  sections: ContextSection[];
  truncated: boolean;
  chunksUsed: number;
  chunksTotal: number;
  charsUsed: number;
  charsTotal: number;
}

/** Instruction terms weigh 3x more than the generic finance/identity terms. */
export function scoreChunk(text: string, instructionKeywords: string[]): number {
  const lower = text.toLowerCase();
  const own = instructionKeywords.filter((k) => lower.includes(k)).length;
  const domain = DOMAIN_KEYWORDS.filter((k) => lower.includes(k)).length;
  return own * 3 + domain;
}

/**
 * Cut a chunk to at most `budget` characters, at a line break when there is one, and narrow its
 * line/row locator range to the lines kept.
 */
function truncateChunk(chunk: StoredChunk, budget: number): StoredChunk {
  if (chunk.text.length <= budget) return chunk;
  let text = chunk.text.slice(0, budget);
  const lastBreak = text.lastIndexOf("\n");
  if (lastBreak > 0) text = text.slice(0, lastBreak);
  const start = /^(line|row) (\d+)$/.exec(chunk.locatorStart);
  const locatorEnd = start ? `${start[1]} ${Number(start[2]) + text.split("\n").length - 1}` : chunk.locatorStart;
  return { ...chunk, text, locatorEnd };
}

/**
 * Pick the chunks most relevant to the instruction within `budget` characters.
 * The first chunk (title, header row) is always included, cut to the budget if it alone exceeds
 * it; output keeps document order.
 */
export function selectContext(instruction: string, chunks: StoredChunk[], budget: number): SelectedContext {
  const charsTotal = chunks.reduce((n, c) => n + c.text.length, 0);
  let chosen: StoredChunk[];
  if (charsTotal <= budget) {
    chosen = chunks;
  } else {
    const keywords = keywordsOf(instruction);
    const [head, ...rest] = chunks;
    const first = head ? truncateChunk(head, budget) : undefined;
    chosen = first ? [first] : [];
    let used = first?.text.length ?? 0;
    const ranked = rest
      .map((c) => ({ c, score: scoreChunk(c.text, keywords) }))
      .sort((a, b) => b.score - a.score || a.c.seq - b.c.seq);
    for (const { c } of ranked) {
      if (used + c.text.length > budget) continue;
      chosen.push(c);
      used += c.text.length;
    }
    chosen.sort((a, b) => a.seq - b.seq);
  }
  const charsUsed = chosen.reduce((n, c) => n + c.text.length, 0);
  return {
    sections: chosen.map((c) => ({ locator: formatLocatorRange(c.locatorStart, c.locatorEnd), text: c.text })),
    truncated: chosen.length < chunks.length || charsUsed < charsTotal,
    chunksUsed: chosen.length,
    chunksTotal: chunks.length,
    charsUsed,
    charsTotal,
  };
}
