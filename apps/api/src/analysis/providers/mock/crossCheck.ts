import type { ComparisonStatus, FindingCategory, Severity } from "@docbench/shared";
import {
  compareAddresses,
  compareCompanies,
  compareIdentifiers,
  compareNames,
  extractPin,
  formatInr,
  isTransposition,
  parseAmount,
  parseCount,
  parseDate,
  type MatchLevel,
} from "../../../lib/normalize.js";
import type {
  CrossDocumentInput,
  CrossDocumentOutput,
  RawComparisonRow,
  RawFact,
  RawFinding,
  RawMissing,
  RawSource,
} from "../types.js";
import { docTypeFromText, humanise, missingKey, periodOf, periodRank, type DocTypeKey } from "./fields.js";

type Doc = CrossDocumentInput["documents"][number] & { type: DocTypeKey };
type Kind = "name" | "company" | "address" | "id" | "amount" | "count";

interface FieldRule {
  field: string;
  label: string;
  kind: Kind;
  mismatch: Severity;
  partial: Severity;
  title: (level: MatchLevel) => string;
}

const RULES: FieldRule[] = [
  { field: "licence_number", label: "Trade licence number", kind: "id", mismatch: "high", partial: "medium", title: () => "Trade licence number does not match" },
  { field: "annual_revenue", label: "Annual revenue", kind: "amount", mismatch: "high", partial: "medium", title: () => "Declared revenue differs from the financial statements" },
  { field: "net_profit", label: "Net profit", kind: "amount", mismatch: "high", partial: "medium", title: () => "Declared net profit differs from the financial statements" },
  {
    field: "registered_address", label: "Registered address", kind: "address", mismatch: "high", partial: "low",
    title: (l) => (l === "mismatch" ? "Registered address and PIN code do not match" : "Registered address written differently"),
  },
  {
    field: "applicant_name", label: "Applicant name", kind: "name", mismatch: "high", partial: "medium",
    title: (l) => (l === "mismatch" ? "Applicant name does not match" : "Applicant name spelled differently across documents"),
  },
  {
    field: "company_name", label: "Company name", kind: "company", mismatch: "high", partial: "medium",
    title: (l) => (l === "mismatch" ? "Company name does not match" : "Company name spelled differently across documents"),
  },
  { field: "employees", label: "Number of employees", kind: "count", mismatch: "medium", partial: "low", title: () => "Employee count differs between documents" },
];

/** Fields shown in the comparison table even when only one document states them. */
const SINGLE_SOURCE_FIELDS: Array<[string, string]> = [
  ["application_date", "Application date"],
  ["licence_expiry", "Licence valid until"],
  ["loan_amount", "Loan amount requested"],
  ["existing_loans", "Existing loans"],
  ["total_debt", "Total debt"],
];

const SEVERITY_RANK: Record<Severity, number> = { high: 0, medium: 1, low: 2, info: 3 };

const src = (doc: Doc, f: RawFact): RawSource => ({ documentId: doc.id, locator: f.locator, quote: f.quote });
const factsOf = (doc: Doc, field: string): RawFact[] => doc.facts.filter((f) => f.field === field);

function compareValues(kind: Kind, a: string, b: string): MatchLevel {
  switch (kind) {
    case "name": return compareNames(a, b);
    case "company": return compareCompanies(a, b);
    case "address": return compareAddresses(a, b);
    case "id": return compareIdentifiers(a, b);
    case "amount":
    case "count": {
      const parse = kind === "amount" ? parseAmount : parseCount;
      const x = parse(a);
      const y = parse(b);
      if (x === null || y === null) return a.trim().toLowerCase() === b.trim().toLowerCase() ? "match" : "mismatch";
      return x === y ? "match" : "mismatch";
    }
  }
}

/** Amounts and counts are reported per fiscal year; names, addresses and identifiers are not. */
const isPeriodic = (kind: Kind): boolean => kind === "amount" || kind === "count";
const PERIODIC_FIELDS = new Set(["annual_revenue", "net_profit", "total_debt", "cash_and_equivalents", "employees"]);

/**
 * The fact to use from one document.
 * - Not period-based: the first fact.
 * - Period-based with `period` given: only a fact for that period (undefined when there is none).
 * - Period-based without `period`: a lone fact, else the latest fact with a known period. Never the
 *   first by document order when periods are unknown: that silently mixes fiscal years.
 */
export function pickFact(facts: RawFact[], period: string | null, periodic: boolean): RawFact | undefined {
  if (!periodic) return facts[0];
  if (period) return facts.find((f) => periodOf(f) === period);
  if (facts.length <= 1) return facts[0];
  return facts
    .map((f) => ({ f, rank: periodRank(periodOf(f) ?? "") }))
    .filter((x) => x.rank >= 0)
    .sort((a, b) => b.rank - a.rank)[0]?.f;
}

/** Periods a document reports a field for, latest first. */
const periodsOf = (facts: RawFact[]): string[] =>
  [...new Set(facts.map(periodOf).filter((p): p is string => p !== null))].sort((a, b) => periodRank(b) - periodRank(a));

/** A value in a form that is equal for equal dates, amounts or texts. */
const comparable = (v: string): string => parseDate(v) ?? String(parseAmount(v) ?? v.trim().toLowerCase().replace(/\s+/g, " "));

const fmtValue = (kind: Kind, v: string): string => {
  if (kind !== "amount") return `"${v}"`;
  const n = parseAmount(v);
  return n === null ? `"${v}"` : formatInr(n);
};

export function crossCheck(input: CrossDocumentInput): CrossDocumentOutput {
  const docs: Doc[] = input.documents.map((d) => ({
    ...d,
    type: docTypeFromText(d.facts.find((f) => f.field === "document_type")?.value ?? ""),
  }));
  const findings: RawFinding[] = [];
  const comparison: RawComparisonRow[] = [];
  const missing: RawMissing[] = [];
  const instruction = input.instruction.toLowerCase();

  /* ---------- which documents are about the applicant's company ---------- */
  const form = docs.find((d) => d.type === "application_form");
  const primaryCompany =
    (form && factsOf(form, "company_name")[0]?.value) ?? docs.flatMap((d) => factsOf(d, "company_name"))[0]?.value ?? null;
  const isRelated = (d: Doc): boolean => {
    const names = factsOf(d, "company_name");
    if (!primaryCompany || names.length === 0) return true;
    return names.some((n) => compareCompanies(primaryCompany, n.value) !== "mismatch");
  };
  const related = docs.filter(isRelated);
  const others = docs.filter((d) => !isRelated(d));
  const reference = form ?? related[0];

  /* ---------- field-by-field comparison ---------- */
  for (const rule of RULES) {
    const periodic = isPeriodic(rule.kind);
    const refDoc = [reference, ...related].find((d): d is Doc => !!d && related.includes(d) && factsOf(d, rule.field).length > 0);
    if (!refDoc) continue;
    const refFact = pickFact(factsOf(refDoc, rule.field), null, periodic);
    if (!refFact) continue;
    // every other document is compared for the reference's fiscal year, never across years
    const refFy = periodic ? periodOf(refFact) : null;
    const picked = new Map<string, RawFact>([[refDoc.id, refFact]]);
    const otherPeriod: Array<{ doc: Doc; fact: RawFact; periods: string[] }> = [];
    for (const d of related) {
      if (d.id === refDoc.id) continue;
      const facts = factsOf(d, rule.field);
      if (facts.length === 0) continue;
      const f = pickFact(facts, refFy, periodic);
      if (f) picked.set(d.id, f);
      else if (refFy) {
        const latest = pickFact(facts, null, true) ?? facts[0]!;
        otherPeriod.push({ doc: d, fact: latest, periods: periodsOf(facts) });
      }
    }
    if (refFy && otherPeriod.length > 0) {
      const lines = otherPeriod.map(
        (x) => `${x.doc.name} reports ${x.periods.length ? x.periods.join(", ") : "no stated fiscal year"} (${fmtValue(rule.kind, x.fact.value)})`,
      );
      findings.push({
        category: "insight",
        severity: "low",
        kind: "ai_interpretation",
        title: `${rule.label}: no figure for ${refFy} to compare`,
        detail: `${refDoc.name} states ${fmtValue(rule.kind, refFact.value)} for ${refFy}, but ${lines.join("; ")}. Figures for different fiscal years were not compared; ask for ${refFy} figures to verify the declaration.`,
        confidence: 0.85,
        sources: dedupeSources([src(refDoc, refFact), ...otherPeriod.map((x) => src(x.doc, x.fact))]),
        topic: rule.field,
      });
    }

    let status: ComparisonStatus = picked.size === 1 ? "single_source" : "match";
    const differing: Array<{ doc: Doc; fact: RawFact; level: MatchLevel }> = [];
    for (const d of related) {
      const f = picked.get(d.id);
      if (!f || d.id === refDoc.id) continue;
      const level = compareValues(rule.kind, refFact.value, f.value);
      if (level === "mismatch") status = "mismatch";
      else if (level === "partial" && status !== "mismatch") status = "partial";
      if (level !== "match") differing.push({ doc: d, fact: f, level });
    }

    let note: string | null = null;
    if (rule.kind === "address") {
      const pins = [...new Set([...picked.values()].map((f) => extractPin(f.value)).filter(Boolean))];
      if (pins.length > 1) note = `PIN codes differ: ${pins.join(" vs ")}`;
    }
    if (rule.kind === "id" && differing.some((x) => isTransposition(refFact.value, x.fact.value))) {
      note = "Digits appear transposed";
    }
    if (periodic && refFy && picked.size > 1) note = `Compared for ${refFy}`;
    if (otherPeriod.length > 0) {
      const names = otherPeriod.map((x) => x.doc.name).join(", ");
      note = `${note ? `${note}. ` : ""}Not compared: ${names} ${otherPeriod.length === 1 ? "has" : "have"} no ${refFy} figure`;
    }
    if (periodic && !refFy) {
      const latest = [...picked.values()].map(periodOf).find((p): p is string => p !== null);
      if (latest) note = `${refDoc.name} states no fiscal year; compared with the latest reported period (${latest})`;
    }

    comparison.push({
      field: rule.field,
      label: rule.label,
      status,
      cells: docs.map((d) => {
        const f = picked.get(d.id);
        return { documentId: d.id, value: f?.value ?? null, quote: f?.quote ?? null, locator: f?.locator ?? null };
      }),
      note,
    });

    if (differing.length > 0) {
      const level: MatchLevel = differing.some((x) => x.level === "mismatch") ? "mismatch" : "partial";
      const lines = [
        `${refDoc.name}: ${fmtValue(rule.kind, refFact.value)}`,
        ...differing.map((x) => `${x.doc.name}: ${fmtValue(rule.kind, x.fact.value)}`),
      ];
      let extra = "";
      if (rule.kind === "amount") {
        const a = parseAmount(refFact.value);
        const b = parseAmount(differing[0]!.fact.value);
        if (a && b) extra = ` The declared figure is ${(((a - b) / b) * 100).toFixed(1)}% ${a > b ? "higher" : "lower"} than the documented figure${refFy ? ` for ${refFy}` : ""}.`;
      }
      if (note && rule.kind !== "amount") extra += ` ${note}.`;
      findings.push({
        category: "discrepancy",
        severity: level === "mismatch" ? rule.mismatch : rule.partial,
        kind: "ai_interpretation",
        title: rule.title(level),
        detail: `${rule.label} differs across documents. ${lines.join("; ")}.${extra}`,
        confidence: level === "mismatch" ? 0.95 : 0.8,
        sources: dedupeSources([src(refDoc, refFact), ...differing.map((x) => src(x.doc, x.fact))]),
        topic: rule.field,
      });
    }
  }

  for (const [field, label] of SINGLE_SOURCE_FIELDS) {
    const cells = docs.map((d) => {
      const f = related.includes(d) ? pickFact(factsOf(d, field), null, PERIODIC_FIELDS.has(field)) : undefined;
      return { documentId: d.id, value: f?.value ?? null, quote: f?.quote ?? null, locator: f?.locator ?? null };
    });
    const present = cells.filter((c) => c.value !== null);
    if (present.length === 0) continue;
    const same = new Set(present.map((c) => comparable(c.value!))).size === 1;
    comparison.push({ field, label, status: present.length === 1 ? "single_source" : same ? "match" : "mismatch", cells, note: null });
  }

  /* ---------- risks ---------- */
  // the application form's own date, when there is one
  const appDate = [...(form ? [form] : []), ...related].flatMap((d) => factsOf(d, "application_date").map((f) => ({ d, f })))[0];
  const refDate = appDate ? parseDate(appDate.f.value) : null;
  for (const d of related) {
    for (const f of factsOf(d, "licence_expiry")) {
      const expiry = parseDate(f.value);
      const against = refDate ?? new Date().toISOString().slice(0, 10);
      if (!expiry || expiry >= against) continue;
      const days = Math.round((Date.parse(against) - Date.parse(expiry)) / 86_400_000);
      findings.push({
        category: "risk",
        severity: "high",
        kind: "ai_interpretation",
        title: refDate ? "Trade licence expired before the application date" : "Trade licence has expired",
        detail: `${d.name} is valid until ${f.value}${appDate ? `, but the application is dated ${appDate.f.value}` : ""} (${days} days later). Evidence of renewal is needed before approval.`,
        confidence: 0.95,
        sources: dedupeSources([src(d, f), ...(appDate ? [src(appDate.d, appDate.f)] : [])]),
        topic: "licence_expiry",
      });
    }
  }

  for (const d of related) {
    for (const f of factsOf(d, "existing_loans")) {
      if (parseAmount(f.value) !== 0) continue;
      const evidence: RawSource[] = [];
      const reasons: string[] = [];
      for (const o of related) {
        const emis = factsOf(o, "loan_repayment");
        if (emis.length > 0) {
          evidence.push(...emis.map((e) => src(o, e)));
          reasons.push(`${o.name} shows ${emis.length} loan EMI debit${emis.length > 1 ? "s" : ""} (${emis[0]!.value})`);
        }
        // the latest reported period; skipped when several figures have no readable period
        const debt = pickFact(factsOf(o, "total_debt"), null, true);
        const amount = debt ? parseAmount(debt.value) : null;
        if (debt && amount && amount > 0) {
          const period = periodOf(debt);
          evidence.push(src(o, debt));
          reasons.push(`${o.name} reports total debt of ${formatInr(amount)}${period ? ` (${period})` : ""}`);
        }
      }
      if (evidence.length === 0) continue;
      findings.push({
        category: "risk",
        severity: "high",
        kind: "ai_interpretation",
        title: `"Existing loans: ${f.value}" is contradicted by other documents`,
        detail: `${d.name} declares no existing loans, but ${reasons.join("; ")}. The applicant appears to have undisclosed borrowings.`,
        confidence: 0.9,
        sources: dedupeSources([src(d, f), ...evidence]),
        topic: "existing_loans",
      });
    }
  }

  const limits = docs.flatMap((d) => factsOf(d, "unsecured_exposure_limit").map((f) => ({ d, f })));
  const loan = related.flatMap((d) => factsOf(d, "loan_amount").map((f) => ({ d, f })))[0];
  for (const { d, f } of limits) {
    const limit = parseAmount(f.value);
    const requested = loan ? parseAmount(loan.f.value) : null;
    const exceeds = limit !== null && requested !== null && requested > limit;
    const collateral = related.flatMap((o) => factsOf(o, "collateral"))[0];
    findings.push({
      category: exceeds ? "risk" : "insight",
      severity: exceeds ? "medium" : "info",
      kind: "ai_interpretation",
      title: exceeds ? "Requested loan exceeds the unsecured exposure limit in the lending policy" : `${f.label}: ${f.value}`,
      detail: exceeds
        ? `The policy caps unsecured exposure at ${formatInr(limit!)}, and ${formatInr(requested!)} is requested.${collateral ? ` Collateral is offered (${collateral.value}), so the limit applies only to any unsecured portion.` : " No collateral is stated, so the loan would breach the limit."}`
        : `${d.name} sets the maximum unsecured exposure at ${f.value}.`,
      confidence: exceeds ? 0.75 : 0.9,
      sources: dedupeSources([src(d, f), ...(exceeds && loan ? [src(loan.d, loan.f)] : [])]),
      ...(exceeds ? { topic: "unsecured_exposure_limit" } : {}),
    });
  }

  for (const d of docs) {
    for (const f of factsOf(d, "relevant_passage")) {
      if (limits.some((l) => l.f.quote === f.quote)) continue;
      findings.push({
        category: "insight", severity: "info", kind: "ai_interpretation",
        title: `Relevant text in ${d.name}: ${f.label}`,
        detail: f.value, confidence: 0.6, sources: [src(d, f)],
      });
    }
  }

  /* ---------- missing information ---------- */
  const presentTypes = new Set(related.map((d) => d.type));
  const outstanding = related.flatMap((d) => factsOf(d, "outstanding_item").map((f) => ({ d, f })));
  const coveredOutstanding = new Set<RawFact>();
  for (const d of related) {
    for (const f of factsOf(d, "attachments")) {
      const items = f.value.split(/,|\band\b/i).map((s) => s.trim()).filter(Boolean);
      for (const item of items) {
        const type = docTypeFromText(item);
        if (type === "other" || presentTypes.has(type)) continue;
        const word = item.toLowerCase().split(/\s+/)[0] ?? item;
        const also = outstanding.filter((o) => o.f.value.toLowerCase().includes(word));
        also.forEach((o) => coveredOutstanding.add(o.f));
        const itemName = humanise(item);
        missing.push({
          item: itemName,
          reason: `Listed as an attachment in ${d.name} but not among the uploaded documents.${also.length ? ` ${also.map((o) => `${o.d.name} records: "${o.f.value}"`).join("; ")}.` : ""}`,
          expectedIn: "Application attachments",
          sources: dedupeSources([src(d, f), ...also.map((o) => src(o.d, o.f))]),
        });
      }
    }
    for (const f of factsOf(d, "signature")) {
      if (!/not signed|unsigned|pending|^[\s_.-]*$/i.test(f.value)) continue;
      missing.push({
        item: "Applicant signature",
        reason: `The declaration in ${d.name} is not signed ("${f.value}").`,
        expectedIn: d.name,
        sources: [src(d, f)],
      });
    }
  }
  for (const o of outstanding) {
    if (coveredOutstanding.has(o.f)) continue;
    missing.push({ item: humanise(o.f.value), reason: `Recorded as outstanding in ${o.d.name}.`, expectedIn: null, sources: [src(o.d, o.f)] });
  }
  const expected = new Set<RawMissing>(); // inferred from what a loan file normally contains, not stated
  if (form) {
    for (const type of ["trade_licence", "financial_statements", "bank_statement", "kyc_note"] as const) {
      if (presentTypes.has(type) || missing.some((m) => docTypeFromText(m.item) === type)) continue;
      const title = form.facts.find((f) => f.field === "document_type")!;
      const item: RawMissing = {
        item: humanise(type),
        reason: `A loan application normally needs a ${humanise(type).toLowerCase()}, and none was included in this analysis.`,
        expectedIn: "Case documents",
        sources: [src(form, title)],
      };
      expected.add(item);
      missing.push(item);
    }
  }
  for (const m of missing) {
    findings.push({
      category: "missing",
      severity: /signature|gst/i.test(m.item) ? "high" : "medium",
      kind: expected.has(m) || new Set(m.sources.map((x) => x.documentId)).size > 1 ? "ai_interpretation" : "extracted_fact",
      title: `Missing: ${m.item}`,
      detail: m.reason,
      confidence: 0.9,
      sources: m.sources,
      topic: `missing:${missingKey(m.item)}`,
    });
  }

  /* ---------- other companies & instruction emphasis ---------- */
  for (const d of others) {
    const name = factsOf(d, "company_name")[0]!;
    findings.push({
      category: "insight",
      severity: "info",
      kind: "ai_interpretation",
      title: `${d.name} describes a different company`,
      detail: `${d.name} is about ${name.value}, not ${primaryCompany}. It was excluded from the consistency checks${/financ|compar|position|revenue|profit/.test(instruction) ? " and used for the financial comparison instead" : ""}.`,
      confidence: 0.85,
      sources: [src(d, name)],
    });
  }

  const financialFocus = /financ|compar|position|revenue|profit|debt|margin|perform/.test(instruction);
  const dateFocus = /date|deadline|expir|obligat|timeline|due|emi|repay|covenant|renew/.test(instruction);
  const beforeEmphasis = findings.length;
  if (financialFocus) financialComparison(docs, comparison, findings);
  if (dateFocus) dateTimeline(related, findings);
  // findings answering the instruction directly are shown first
  const pinned = new Set<RawFinding>([
    ...findings.slice(beforeEmphasis),
    ...findings.filter((f) => f.sources.some((s) => limits.some((l) => l.f.quote === s.quote))),
  ]);

  /* ---------- order & summary ---------- */
  const categoryOrder: FindingCategory[] = dateFocus
    ? ["risk", "discrepancy", "missing", "insight", "match"]
    : financialFocus
      ? ["discrepancy", "insight", "risk", "missing", "match"]
      : ["discrepancy", "risk", "missing", "insight", "match"];
  findings.sort(
    (a, b) =>
      Number(pinned.has(b)) - Number(pinned.has(a)) ||
      SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] || categoryOrder.indexOf(a.category) - categoryOrder.indexOf(b.category),
  );

  const count = (c: FindingCategory): number => findings.filter((f) => f.category === c).length;
  const top = findings.filter((f) => f.severity === "high").slice(0, 4).map((f) => f.title.toLowerCase());
  const summary = [
    `Reviewed ${docs.length} document${docs.length === 1 ? "" : "s"} for: "${input.instruction}".`,
    `Found ${count("discrepancy")} discrepanc${count("discrepancy") === 1 ? "y" : "ies"}, ${count("risk")} risk${count("risk") === 1 ? "" : "s"} and ${missing.length} missing item${missing.length === 1 ? "" : "s"}.`,
    top.length ? `Most important: ${top.join("; ")}.` : "No high-severity issues were found.",
    others.length ? `${others.map((d) => d.name).join(", ")} relate${others.length === 1 ? "s" : ""} to a different company.` : "",
    "Generated by the offline rule-based analyst (mock provider).",
  ]
    .filter(Boolean)
    .join(" ");

  return { summary, findings, comparison, missing };
}

function dedupeSources(sources: RawSource[]): RawSource[] {
  const seen = new Set<string>();
  return sources.filter((s) => {
    const key = `${s.documentId}|${s.quote}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

const METRICS: Array<[string, string]> = [
  ["annual_revenue", "Revenue"],
  ["net_profit", "Net profit"],
  ["total_debt", "Total debt"],
  ["cash_and_equivalents", "Cash and equivalents"],
  ["employees", "Employees"],
];

/** Side-by-side metrics of every company that has financial statements, plus ratio insights. */
function financialComparison(docs: Doc[], comparison: RawComparisonRow[], findings: RawFinding[]): void {
  const statements = docs.filter((d) => d.type === "financial_statements" && factsOf(d, "company_name").length > 0);
  if (statements.length < 2) return;
  const metric = (d: Doc, field: string): RawFact | undefined => pickFact(factsOf(d, field), null, true);
  for (const [field, label] of METRICS) {
    if (!statements.some((d) => metric(d, field))) continue;
    comparison.push({
      field: `company_${field}`,
      label: `${label} (latest FY), by company`,
      status: "partial",
      cells: docs.map((d) => {
        const f = statements.includes(d) ? metric(d, field) : undefined;
        return { documentId: d.id, value: f?.value ?? null, quote: f?.quote ?? null, locator: f?.locator ?? null };
      }),
      note: "Different companies: values are compared side by side, not expected to match.",
    });
  }
  const profile = statements.map((d) => {
    const n = (field: string): number | null => {
      const f = metric(d, field);
      return f ? parseAmount(f.value) : null;
    };
    return { d, company: factsOf(d, "company_name")[0]!.value, revenue: n("annual_revenue"), profit: n("net_profit"), debt: n("total_debt") };
  });
  const pct = (a: number | null, b: number | null): string => (a !== null && b ? `${((a / b) * 100).toFixed(1)}%` : "n/a");
  const lines = profile.map(
    (p) =>
      `${p.company}: revenue ${p.revenue !== null ? formatInr(p.revenue) : "n/a"}, net margin ${pct(p.profit, p.revenue)}, debt-to-revenue ${pct(p.debt, p.revenue)}`,
  );
  const leanest = [...profile].sort((a, b) => (a.debt ?? 0) / (a.revenue || 1) - (b.debt ?? 0) / (b.revenue || 1))[0]!;
  findings.push({
    category: "insight",
    severity: "info",
    kind: "ai_interpretation",
    title: "Financial position compared across companies",
    detail: `${lines.join("; ")}. ${leanest.company} carries the least debt relative to revenue.`,
    confidence: 0.8,
    sources: dedupeSources(
      profile.flatMap((p) => ["annual_revenue", "net_profit", "total_debt"].map((f) => metric(p.d, f)).filter((f): f is RawFact => !!f).map((f) => src(p.d, f))),
    ),
  });
}

const DATE_FIELDS = ["application_date", "licence_issue_date", "licence_expiry", "statement_period", "loan_repayment", "verified_by"];

/** A dated list of the key dates and repayment obligations found in the documents. */
function dateTimeline(docs: Doc[], findings: RawFinding[]): void {
  const dated = docs
    .flatMap((d) => d.facts.filter((f) => DATE_FIELDS.includes(f.field)).map((f) => ({ d, f, date: parseDate(f.value) })))
    .filter((x) => x.date)
    .sort((a, b) => a.date!.localeCompare(b.date!));
  if (dated.length === 0) return;
  findings.push({
    category: "insight",
    severity: "info",
    kind: "ai_interpretation",
    title: "Key dates and obligations",
    detail: dated.map((x) => `${x.date}: ${x.f.label} — ${x.f.value} (${x.d.name})`).join("; "),
    confidence: 0.85,
    sources: dedupeSources(dated.slice(0, 10).map((x) => src(x.d, x.f))),
  });
}
