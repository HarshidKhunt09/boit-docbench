/* Display text helpers: sentence case for model-written labels, short document names. */

/** Abbreviations that stay upper case wherever they appear. */
const ACRONYMS = new Set(["GST", "GSTIN", "PIN", "KYC", "EMI", "EMIS", "INR", "PAN", "FY", "CSV", "PDF", "ID", "IFSC", "CIN", "TL", "OCR", "PAT", "LLP", "UPI", "NACH", "TDS", "MSME"]);

const isAcronym = (word: string): boolean => {
  const bare = word.replace(/[^A-Za-z]/g, "");
  return bare.length > 0 && (ACRONYMS.has(bare.toUpperCase()) && bare === bare.toUpperCase());
};
/** "Revenue", "Licence" – a capitalised ordinary word (not "GST", not "FY2025-26", not "TL-2024"). */
const isCapitalised = (word: string): boolean => /^[("'“‘]?[A-Z][a-z]+(?:['’-][A-Za-z]+)*[)"'”’:,.;!?]*$/.test(word);
const isLowerWord = (word: string): boolean => /^[("'“‘]?[a-z][a-z]*(?:['’-][a-z]+)*[)"'”’:,.;!?]*$/.test(word);

/**
 * "Existing Loans Not Disclosed" -> "Existing loans not disclosed"; "Trade Licence Number" ->
 * "Trade licence number"; "GST Certificate Not Received" -> "GST certificate not received".
 * Text that is already sentence case (most words after the first are lower case) is left alone,
 * so names inside ordinary sentences ("Priya Raman") are not touched. Acronyms, identifiers and
 * periods such as FY2025-26 keep their case; quoted parts are never changed.
 */
export function toSentenceCase(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return text;
  // leave quoted parts ("Existing loans: None") exactly as written
  const parts = trimmed.split(/("[^"]*"|“[^”]*”)/);
  const words = parts.filter((_, i) => i % 2 === 0).join(" ").split(/\s+/).filter(Boolean);
  const rest = words.slice(1);
  const capitalised = rest.filter(isCapitalised).length;
  const lower = rest.filter(isLowerWord).length;
  if (capitalised === 0 || capitalised <= lower) return upperFirst(trimmed);
  let first = true;
  const out = parts.map((part, i) => {
    if (i % 2 === 1) {
      first = false;
      return part;
    }
    return part.replace(/\S+/g, (word) => {
      const keep = first || isAcronym(word) || !isCapitalised(word);
      first = false;
      return keep ? word : word.toLowerCase();
    });
  });
  return upperFirst(out.join(""));
}

const upperFirst = (s: string): string => {
  const i = s.search(/[A-Za-z]/);
  return i < 0 ? s : s.slice(0, i) + s.charAt(i).toUpperCase() + s.slice(i + 1);
};

/**
 * A short, readable name for a document from its file name: "01-loan-application-form.pdf" ->
 * "loan application form"; "04b-bank-statement-scan.png" -> "bank statement scan";
 * "06-kyc-note.md" -> "KYC note". Falls back to the file name when nothing is left.
 */
export function displayName(fileName: string): string {
  const base = fileName.replace(/\.[A-Za-z0-9]{1,5}$/, "");
  const words = base
    .replace(/^\d+[a-z]?(?=[-_ .])[-_ .]+/i, "")
    .split(/[-_\s.]+/)
    .filter(Boolean)
    .map((w) => (ACRONYMS.has(w.toUpperCase()) ? w.toUpperCase() : /^[A-Z0-9]+$/.test(w) && w.length > 1 ? w : w.toLowerCase()));
  return words.length > 0 ? words.join(" ") : fileName;
}

/** Same name at the start of a sentence: "Loan application form", "KYC note". */
export const displayNameStart = (fileName: string): string => upperFirst(displayName(fileName));
