/* Keyword helpers shared by context selection and the mock analyst. */

const STOPWORDS = new Set(
  "a an and are as at be between by can do does for from has have how i in into is it its me my of on or our please show tell that the their them then there these this to us was we what when where which who why will with within without you your all any each other identify find list give compare check summarise summarize document documents doc docs".split(
    " ",
  ),
);

/** Lower-case content words (>= 3 chars), de-duplicated, with a light plural stem. */
export function keywordsOf(text: string): string[] {
  const out = new Set<string>();
  for (const raw of text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []) {
    if (raw.length < 3 || STOPWORDS.has(raw)) continue;
    out.add(raw.length > 4 ? raw.replace(/(ies|es|s)$/, "") : raw);
  }
  return [...out];
}

/** Finance and identity terms that make a chunk worth sending even when the instruction is vague. */
export const DOMAIN_KEYWORDS = [
  "name", "address", "licen", "revenue", "profit", "debt", "loan", "date", "valid", "expir", "employee",
  "signature", "gst", "account", "balance", "emi", "applicant", "company", "registered", "amount", "total",
];
