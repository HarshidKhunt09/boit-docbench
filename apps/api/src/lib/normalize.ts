/* Value normalisation shared by the mock analyst and citation verification. */

/** Normalise for quote matching: NFKC, lower case, straight quotes, plain dashes, collapsed whitespace. */
export function normalizeForMatch(input: string): { text: string; map: number[] } {
  const out: string[] = [];
  const map: number[] = [];
  let pendingSpace = false;
  for (let i = 0; i < input.length; i++) {
    let ch = input[i]!.normalize("NFKC").toLowerCase();
    if (/\s/.test(ch)) {
      pendingSpace = out.length > 0;
      continue;
    }
    ch = ch.replace(/[‘’‚′`]/g, "'").replace(/[“”„″]/g, '"').replace(/[‐-―−]/g, "-");
    if (pendingSpace) {
      out.push(" ");
      map.push(i);
      pendingSpace = false;
    }
    for (const c of ch) {
      out.push(c);
      map.push(i);
    }
  }
  return { text: out.join(""), map };
}

export const normalizeText = (s: string): string => normalizeForMatch(s).text;

/* ----------------------------- amounts ----------------------------- */

/** "INR 2,40,00,000" -> 24000000; "₹1.92 Cr" -> 19200000; "5 lakh" -> 500000; "None" -> 0. */
export function parseAmount(raw: string): number | null {
  const s = raw.toLowerCase().replace(/₹|inr|rs\.?/g, " ").trim();
  if (/^(none|nil|no|not applicable|n\/a|-)\.?$/.test(s)) return 0;
  const m = /(-?\d[\d,]*(?:\.\d+)?)\s*(crore|cr|lakh|lac|l|million|mn|m|k|thousand)?\b/.exec(s);
  if (!m) return null;
  const n = Number(m[1]!.replaceAll(",", ""));
  if (!Number.isFinite(n)) return null;
  const unit = m[2] ?? "";
  const mult =
    unit === "crore" || unit === "cr" ? 1e7
    : unit === "lakh" || unit === "lac" || unit === "l" ? 1e5
    : unit === "million" || unit === "mn" || unit === "m" ? 1e6
    : unit === "k" || unit === "thousand" ? 1e3
    : 1;
  return Math.round(n * mult);
}

/** Indian digit grouping: 24000000 -> "2,40,00,000". */
export function formatIndian(n: number): string {
  const neg = n < 0;
  const s = String(Math.abs(Math.round(n)));
  const last3 = s.slice(-3);
  const rest = s.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",");
  return `${neg ? "-" : ""}${rest ? `${rest},` : ""}${last3}`;
}

/** 24000000 -> "INR 2,40,00,000 (₹2.40 Cr)"; small values without the crore/lakh hint. */
export function formatInr(n: number): string {
  const hint = n >= 1e7 ? ` (₹${(n / 1e7).toFixed(2)} Cr)` : n >= 1e5 ? ` (₹${(n / 1e5).toFixed(2)} L)` : "";
  return `INR ${formatIndian(n)}${hint}`;
}

/* ------------------------------ dates ------------------------------ */

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
};

/** "04 November 2026", "15 Sep 2026", "2026-11-04", "04/11/2026" (day first) -> "2026-11-04". */
export function parseDate(raw: string): string | null {
  const s = raw.toLowerCase();
  const iso = (y: number, m: number, d: number): string | null =>
    m >= 1 && m <= 12 && d >= 1 && d <= 31 ? `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}` : null;
  let m = /\b(\d{1,2})(?:st|nd|rd|th)?[\s-]+([a-z]{3,9})\.?,?[\s-]+(\d{4})\b/.exec(s);
  if (m) {
    const month = MONTHS[m[2]!.slice(0, 4)] ?? MONTHS[m[2]!.slice(0, 3)];
    if (month) return iso(Number(m[3]), month, Number(m[1]));
  }
  m = /\b([a-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})\b/.exec(s);
  if (m) {
    const month = MONTHS[m[1]!.slice(0, 3)];
    if (month) return iso(Number(m[3]), month, Number(m[2]));
  }
  m = /\b(\d{4})-(\d{2})-(\d{2})\b/.exec(s);
  if (m) return iso(Number(m[1]), Number(m[2]), Number(m[3]));
  m = /\b(\d{1,2})[/.](\d{1,2})[/.](\d{4})\b/.exec(s);
  if (m) return iso(Number(m[3]), Number(m[2]), Number(m[1]));
  return null;
}

/* --------------------------- comparisons --------------------------- */

export type MatchLevel = "match" | "partial" | "mismatch";

const words = (s: string): string[] =>
  s.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter(Boolean);

const HONORIFICS = new Set(["mr", "mrs", "ms", "miss", "dr", "shri", "smt"]);

/** "Priya Raman" vs "Priya R. Raman" -> partial (middle initial); exact token match -> match. */
export function compareNames(a: string, b: string): MatchLevel {
  const ta = words(a).filter((w) => !HONORIFICS.has(w));
  const tb = words(b).filter((w) => !HONORIFICS.has(w));
  if (ta.join(" ") === tb.join(" ")) return "match";
  const full = (t: string[]): string[] => t.filter((w) => w.length > 1);
  const fa = full(ta);
  const fb = full(tb);
  if (fa.length === 0 || fb.length === 0) return "mismatch";
  const [small, big] = fa.length <= fb.length ? [fa, fb] : [fb, fa];
  return small.every((w) => big.includes(w)) ? "partial" : "mismatch";
}

const COMPANY_SUFFIX = /\b(private|pvt|limited|ltd|llp|inc|co|company|corp|corporation|plc)\b\.?/g;
const stem = (w: string): string => w.replace(/ies$/, "y").replace(/(?<!s)s$/, "");

/** "Northwind Bakery Pvt Ltd" vs "Northwind Bakeries Pvt Ltd" -> partial; other company -> mismatch. */
export function compareCompanies(a: string, b: string): MatchLevel {
  const na = words(a).join(" ");
  const nb = words(b).join(" ");
  if (na === nb) return "match";
  const core = (s: string): string[] => words(s.toLowerCase().replace(COMPANY_SUFFIX, " "));
  const ca = core(a);
  const cb = core(b);
  if (ca.join(" ") === cb.join(" ")) return "partial";
  if (ca.length > 0 && ca.map(stem).join(" ") === cb.map(stem).join(" ")) return "partial";
  return "mismatch";
}

const ADDRESS_ABBR: Record<string, string> = { rd: "road", st: "street", ave: "avenue", ln: "lane", nr: "near", opp: "opposite" };
export const extractPin = (s: string): string | null => /\b(\d{6})\b/.exec(s)?.[1] ?? null;

/** Different PIN code -> mismatch; same text after expanding abbreviations -> match; else partial. */
export function compareAddresses(a: string, b: string): MatchLevel {
  const pa = extractPin(a);
  const pb = extractPin(b);
  if (pa && pb && pa !== pb) return "mismatch";
  const squash = (s: string): string => words(s).map((w) => ADDRESS_ABBR[w] ?? w).join("");
  return squash(a) === squash(b) ? "match" : "partial";
}

export const compareIdentifiers = (a: string, b: string): MatchLevel =>
  a.toUpperCase().replace(/[\s.]/g, "") === b.toUpperCase().replace(/[\s.]/g, "") ? "match" : "mismatch";

/** Same characters in a different order, e.g. 55812 vs 55821. */
export const isTransposition = (a: string, b: string): boolean =>
  a !== b && a.length === b.length && [...a].sort().join("") === [...b].sort().join("");
