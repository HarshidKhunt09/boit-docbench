import Papa from "papaparse";
import type { ContextSection, PerDocumentInput, PerDocumentOutput, RawFact } from "../types.js";
import { canonicalField, DOC_TYPE_LABEL, humanise, normalisePeriod, type DocTypeKey } from "./fields.js";
import { keywordsOf } from "../../keywords.js";

interface Line {
  text: string;
  locator: string;
}

/** Expand a section ("lines 3–9", "rows 2–5", "p.2", "ocr") into its lines with exact locators. */
function linesOf(section: ContextSection): Line[] {
  const range = /^(lines|rows) (\d+)–(\d+)$/.exec(section.locator) ?? /^(line|row) (\d+)$/.exec(section.locator);
  return section.text.split("\n").map((text, i) => {
    if (!range) return { text, locator: section.locator };
    const unit = range[1]!.startsWith("line") ? "line" : "row";
    return { text, locator: `${unit} ${Number(range[2]) + i}` };
  });
}

const LABEL_VALUE = /^([A-Za-z][A-Za-z0-9 ()/&.,'-]{0,60}?)\s*:\s+(\S.*)$/;
const BULLET = /^\s*(?:[-*•]\s+)/;
const COMPANY = /\b(pvt|private|ltd|limited|llp|inc|corp)\b/i;

function classify(input: PerDocumentInput, text: string): DocTypeKey {
  const t = text.toLowerCase();
  if (/loan application|application form/.test(t)) return "application_form";
  if (input.document.format === "csv" && /revenue|profit|audited|metric/.test(t)) return "financial_statements";
  if (/trade licen[cs]e/.test(t) && /licen[cs]e (number|no)/.test(t)) return "trade_licence";
  if (/account statement|bank statement|opening balance/.test(t)) return "bank_statement";
  if (/\bkyc\b/.test(t)) return "kyc_note";
  if (/gst certificate|gstin/.test(t)) return "gst_certificate";
  if (/\bpolicy\b|\bclause \d+/.test(t)) return "policy";
  return "other";
}

function csvFacts(lines: Line[]): RawFact[] {
  const parse = (s: string): string[] => Papa.parse<string[]>(s).data[0] ?? [];
  const header = lines.find((l) => l.locator === "row 1");
  if (!header) return [];
  const cols = parse(header.text).map((h) => h.trim().toLowerCase());
  const metricCol = cols.findIndex((c) => c === "metric" || c === "item" || c === "line_item");
  const valueCol = cols.findIndex((c) => /^(value|amount)/.test(c));
  const companyCol = cols.findIndex((c) => /company|entity|business/.test(c));
  const yearCol = cols.findIndex((c) => /year|period|fy/.test(c));
  const facts: RawFact[] = [];
  const seenCompanies = new Set<string>();
  for (const line of lines) {
    if (line.locator === "row 1" || !line.text.trim()) continue;
    const cells = parse(line.text);
    const company = companyCol >= 0 ? cells[companyCol]?.trim() : undefined;
    if (company && !seenCompanies.has(company)) {
      seenCompanies.add(company);
      facts.push({ field: "company_name", label: cols[companyCol] ?? "company", value: company, quote: line.text, locator: line.locator });
    }
    if (metricCol >= 0 && valueCol >= 0) {
      const metric = cells[metricCol]?.trim();
      const value = cells[valueCol]?.trim();
      if (!metric || !value) continue;
      const fy = yearCol >= 0 ? cells[yearCol]?.trim() : "";
      facts.push({
        field: canonicalField(metric),
        label: `${humanise(metric)}${fy ? ` ${fy}` : ""}`,
        value,
        quote: line.text,
        locator: line.locator,
        period: normalisePeriod(fy),
      });
    } else if (facts.length < 60) {
      cells.forEach((cell, i) => {
        const h = cols[i];
        if (h && cell.trim() && i !== companyCol) {
          const period = yearCol >= 0 && i !== yearCol ? normalisePeriod(cells[yearCol]) : null;
          facts.push({ field: canonicalField(h), label: h, value: cell.trim(), quote: line.text, locator: line.locator, period });
        }
      });
    }
  }
  return facts;
}

function labelFacts(lines: Line[]): RawFact[] {
  const facts: RawFact[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const stripped = line.text.replace(BULLET, "").trim();
    if (!stripped || stripped.startsWith("#")) continue;
    const m = LABEL_VALUE.exec(stripped);
    if (!m) continue;
    const label = m[1]!.trim();
    let value = m[2]!.trim();
    let quote = stripped;
    // a value ending with "," continues on the next line ("Attachments listed: a, b,\nc, d")
    const next = lines[i + 1];
    if (value.endsWith(",") && next && next.text.trim() && !LABEL_VALUE.test(next.text.trim())) {
      value = `${value} ${next.text.trim()}`;
      quote = `${stripped}\n${next.text.trim()}`;
      i++;
    }
    let field = canonicalField(label);
    if (field === "notable_debit" && /\bemi\b|loan|finance/i.test(value)) field = "loan_repayment";

    if (field === "applicant_name" && value.includes(",")) {
      // "Customer: Priya Raman, Managing Director, Northwind Bakery Pvt Ltd"
      const parts = value.split(",").map((p) => p.trim());
      const name = parts[0]!;
      facts.push({ field, label, value: name, quote: stripped.slice(0, stripped.indexOf(name) + name.length), locator: line.locator });
      const company = parts.slice(1).find((p) => COMPANY.test(p));
      if (company) facts.push({ field: "company_name", label: `${label} (company)`, value: company, quote, locator: line.locator });
      continue;
    }
    facts.push({ field, label, value, quote, locator: line.locator });
  }
  return facts;
}

/** Lines of prose that match the instruction (e.g. a policy clause about unsecured exposure). */
function passageFacts(lines: Line[], instruction: string, used: Set<string>): RawFact[] {
  const keywords = keywordsOf(instruction);
  if (keywords.length === 0) return [];
  const scored = lines
    .filter((l) => l.text.trim().length > 30 && !used.has(l.text))
    .map((l) => {
      const lower = l.text.toLowerCase();
      return { line: l, score: keywords.filter((k) => lower.includes(k)).length };
    })
    .filter((s) => s.score >= Math.min(2, keywords.length))
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
  return scored.map(({ line }) => {
    const text = line.text.trim();
    const clause = /^(clause [\w.-]+)/i.exec(text)?.[1];
    return { field: "relevant_passage", label: clause ?? "Relevant passage", value: text, quote: text, locator: line.locator };
  });
}

function limitFacts(lines: Line[]): RawFact[] {
  const facts: RawFact[] = [];
  for (const l of lines) {
    const m = /unsecured exposure[^.]*?((?:INR|Rs\.?|₹)\s?[\d,]+(?:\.\d+)?)/i.exec(l.text);
    if (m) {
      const clause = /^(clause [\w.-]+)/i.exec(l.text.trim())?.[1];
      facts.push({
        field: "unsecured_exposure_limit",
        label: `Maximum unsecured exposure${clause ? ` (${clause})` : ""}`,
        value: m[1]!,
        quote: l.text.trim(),
        locator: l.locator,
      });
    }
  }
  return facts;
}

/** Deterministic per-document pass: classify the document and pull out key-value facts. */
export function extractDocumentFacts(input: PerDocumentInput): PerDocumentOutput {
  const lines = input.sections.flatMap(linesOf);
  const fullText = lines.map((l) => l.text).join("\n");
  const type = classify(input, fullText);
  const title = lines.find((l) => l.text.trim());

  const facts: RawFact[] = [];
  if (title) {
    facts.push({ field: "document_type", label: "Document type", value: DOC_TYPE_LABEL[type], quote: title.text.replace(/^#+\s*/, "").trim(), locator: title.locator });
  }
  facts.push(...(input.document.format === "csv" ? csvFacts(lines) : labelFacts(lines)));
  facts.push(...limitFacts(lines));
  const used = new Set(facts.map((f) => f.quote));
  facts.push(...passageFacts(lines, input.instruction, used));

  const entity = facts.find((f) => f.field === "company_name")?.value;
  const keyCount = facts.filter((f) => f.field !== "document_type").length;
  const summary =
    `${DOC_TYPE_LABEL[type]}${entity ? ` for ${entity}` : ""}. ` +
    `${keyCount} key value${keyCount === 1 ? "" : "s"} extracted` +
    (input.truncated ? " from the sections most relevant to the instruction (long document)." : ".");
  return { summary, facts };
}
