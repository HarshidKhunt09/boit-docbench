/* Label synonyms -> canonical snake_case fields used by the mock analyst. */

const SYNONYMS: Record<string, string[]> = {
  applicant_name: ["applicant name", "applicant", "licence holder", "license holder", "customer", "customer name", "borrower name", "name of applicant", "proprietor", "director name"],
  company_name: ["registered company name", "company name", "business name", "account holder", "account name", "company", "name of business", "entity name", "legal name", "borrower"],
  registered_address: ["registered address", "premises", "business address", "address of premises", "registered office", "office address"],
  residential_address: ["residential address", "home address", "permanent address"],
  licence_number: ["trade licence no", "trade license no", "trade licence number", "licence number", "license number", "licence no", "license no"],
  company_registration_number: ["company registration no", "company registration number", "registration no", "cin"],
  annual_revenue: ["annual revenue", "revenue", "turnover", "annual turnover", "sales", "total revenue"],
  net_profit: ["net profit", "profit after tax", "pat", "net income"],
  total_debt: ["total debt", "borrowings", "total borrowings", "debt"],
  existing_loans: [
    "existing loans outstanding", "existing loans", "existing loan", "outstanding loans", "loans outstanding",
    "existing borrowings", "existing debt", "outstanding debt", "existing liabilities",
  ],
  gst_certificate: ["gst certificate", "gst registration certificate", "gst registration", "gst"],
  gstin: ["gstin", "gst number", "gst no"],
  employees: ["number of employees", "employees", "employee count", "headcount", "staff strength", "no of employees"],
  loan_amount: ["loan amount requested", "loan amount", "amount requested"],
  application_date: ["application date", "date of application"],
  application_reference: ["application reference", "application ref", "reference no"],
  licence_expiry: ["valid until", "valid till", "valid upto", "expiry date", "expires on", "date of expiry"],
  licence_issue_date: ["issued on", "issue date", "date of issue"],
  licence_status: ["status"],
  business_type: ["business type", "nature of business"],
  signature: ["signature", "signed", "applicant signature"],
  attachments: ["attachments listed", "attachments", "enclosures", "documents attached"],
  outstanding_item: ["outstanding item", "outstanding items", "pending item", "pending documents"],
  date_of_birth: ["date of birth", "dob"],
  role: ["role", "designation"],
  email: ["contact email", "email"],
  years_in_operation: ["years in operation", "vintage"],
  loan_purpose: ["purpose"],
  loan_tenure: ["tenure requested", "tenure"],
  collateral: ["collateral offered", "collateral", "security offered"],
  account_number: ["account no", "account number"],
  statement_period: ["period", "statement period"],
  opening_balance: ["opening balance"],
  closing_balance: ["closing balance"],
  total_credits: ["total credits"],
  total_debits: ["total debits"],
  average_balance: ["average monthly balance", "average balance"],
  cheque_returns: ["cheque returns in period", "cheque returns", "bounced cheques"],
  cash_and_equivalents: ["cash and equivalents", "cash"],
  id_document: ["id document checked", "id document", "identity document"],
  verified_by: ["verified by"],
  notable_debit: ["notable debit"],
};

const LOOKUP = new Map<string, string>();
for (const [field, labels] of Object.entries(SYNONYMS)) for (const l of labels) LOOKUP.set(l, field);

/** "Annual revenue FY2025-26" -> "annual revenue"; "Trade licence no." -> "trade licence no". */
export function normaliseLabel(label: string): string {
  return label
    .toLowerCase()
    .replace(/\bfy\s?\d{2,4}(?:\s?[-/]\s?\d{2,4})?\b/g, " ")
    .replace(/\(.*?\)/g, " ")
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Single words specific enough to identify a field when they appear in a finding's title. */
const TITLE_WORDS = new Set(["revenue", "turnover", "employees", "employee", "headcount", "borrowings", "signature", "premises"]);
const TITLE_HINTS: Array<[RegExp, string]> = [
  [/\bexpir(?:y|ed|es)\b|\bvalid until\b/i, "licence_expiry"],
  [/\bexisting loans?\b|\bundisclosed (?:debt|loans?|borrowings?)\b|\bemis?\b/i, "existing_loans"],
  [/\bunsecured exposure\b/i, "unsecured_exposure_limit"],
  [/\bpin(?: code)?\b/i, "registered_address"],
];

/** Canonical fields a free-text title talks about ("Declared net profit differs" -> net_profit). */
export function fieldsMentioned(text: string): string[] {
  const t = ` ${text.toLowerCase().replace(/[^a-z0-9]+/g, " ")} `;
  const found = new Set<string>();
  for (const [label, field] of LOOKUP) {
    if (!label.includes(" ") && !TITLE_WORDS.has(label)) continue;
    if (t.includes(` ${label} `)) found.add(field);
  }
  if (/\bemployee\b/.test(t)) found.add("employees");
  for (const [re, field] of TITLE_HINTS) if (re.test(text)) found.add(field);
  return [...found];
}

/** The canonical field a document label names exactly ("Account holder" -> company_name), else null. */
export const knownField = (label: string): string | null => LOOKUP.get(normaliseLabel(label)) ?? null;

export function canonicalField(label: string): string {
  const norm = normaliseLabel(label);
  const direct = LOOKUP.get(norm);
  if (direct) return direct;
  const snake = norm.replace(/ /g, "_") || "value";
  return LOOKUP.get(snake.replace(/_/g, " ")) ?? snake;
}

/** "FY2025-26" from a label or quote, if any. */
export const fiscalYearOf = (s: string): string | null => {
  const m = /\bFY\s?(\d{4}-\d{2})\b/i.exec(s);
  return m ? `FY${m[1]}` : null;
};

const fy = (endYear: number): string => `FY${endYear - 1}-${String(endYear % 100).padStart(2, "0")}`;

/**
 * Canonical Indian fiscal year for a period as written: "FY2025-26", "FY 2025/26", "2025-2026",
 * "FY26" and "FY2026" all become "FY2025-26". Returns null when no fiscal year can be read.
 */
export function normalisePeriod(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const s = raw.replace(/[–—]/g, "-");
  let m = /\b(?:FY\s?)?(\d{4})\s?[-/]\s?(\d{2}|\d{4})\b/i.exec(s);
  if (m) {
    const start = Number(m[1]);
    const end = m[2]!.length === 2 ? Math.floor(start / 100) * 100 + Number(m[2]) : Number(m[2]);
    return end === start + 1 ? fy(end) : null;
  }
  m = /\bFY\s?(\d{4}|\d{2})\b/i.exec(s);
  if (m) return fy(m[1]!.length === 2 ? 2000 + Number(m[1]) : Number(m[1]));
  return null;
}

/** Sort key for a canonical period ("FY2025-26" -> 2025); -1 when it is not one. */
export function periodRank(period: string): number {
  const m = /^FY(\d{4})-\d{2}$/.exec(period);
  return m ? Number(m[1]) : -1;
}

/** The fiscal year a fact refers to: its structured period, else one written in its label or quote. */
export const periodOf = (fact: { period?: string | null; label: string; quote: string }): string | null =>
  normalisePeriod(fact.period) ?? fiscalYearOf(fact.label) ?? fiscalYearOf(fact.quote);

export const humanise = (snake: string): string => {
  const s = snake.replace(/_/g, " ");
  return s.charAt(0).toUpperCase() + s.slice(1);
};

export type DocTypeKey =
  | "application_form" | "trade_licence" | "financial_statements" | "bank_statement" | "kyc_note" | "gst_certificate" | "policy" | "other";

export const DOC_TYPE_LABEL: Record<DocTypeKey, string> = {
  application_form: "Loan application form",
  trade_licence: "Trade licence",
  financial_statements: "Financial statements",
  bank_statement: "Bank statement",
  kyc_note: "KYC note",
  gst_certificate: "GST certificate",
  policy: "Policy document",
  other: "Document",
};

/** Map free text (a document_type value or an attachment name) to a document type. */
export function docTypeFromText(text: string): DocTypeKey {
  const t = text.toLowerCase();
  if (/\bgst\b/.test(t)) return "gst_certificate";
  if (/loan application|application form/.test(t)) return "application_form";
  if (/licen[cs]e/.test(t)) return "trade_licence";
  if (/financial statement|financials|audited|balance sheet|accounts/.test(t)) return "financial_statements";
  if (/bank|account statement/.test(t)) return "bank_statement";
  if (/\bkyc\b|identity/.test(t)) return "kyc_note";
  if (/policy/.test(t)) return "policy";
  return "other";
}

/** Stable key for a missing item: its document type ("gst_certificate"), "signature", or its normalised words. */
export function missingKey(item: string): string {
  // "Unsigned application form" / "Signed application form" are about the signature, not the form
  if (/signature|\b(?:un)?signed\b|sign-off/i.test(item)) return "signature";
  const type = docTypeFromText(item);
  if (type !== "other") return type;
  return item.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}
