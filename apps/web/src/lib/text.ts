/** Tokens that must never wrap mid-word: file names and fiscal-year labels such as FY2025-26. */
const UNBREAKABLE = /[\w.-]*[\w-]\.(?:pdf|txt|md|markdown|csv|png|jpe?g)\b|\bFY\s?\d{2,4}[-–]\d{2,4}\b/gi;

export interface TextPart {
  text: string;
  keep: boolean;
}

/** Split prose so file names and FY labels can be rendered in no-wrap spans. */
export function splitUnbreakable(text: string): TextPart[] {
  const parts: TextPart[] = [];
  let last = 0;
  for (const m of text.matchAll(UNBREAKABLE)) {
    const start = m.index ?? 0;
    if (start > last) parts.push({ text: text.slice(last, start), keep: false });
    parts.push({ text: m[0], keep: true });
    last = start + m[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last), keep: false });
  return parts;
}

/** File name without its extension (the file icon carries the type). */
export function baseName(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot > 0 && name.length - dot <= 6 ? name.slice(0, dot) : name;
}

/** User-facing locator: "ocr" (image text) reads as "Scan"; everything else is shown as stored. */
export function displayLocator(locator: string | null | undefined): string {
  if (!locator) return "";
  return locator.trim().toLowerCase() === "ocr" ? "Scan" : locator;
}
