import { describe, expect, it } from "vitest";
import { withRuleChecks } from "../src/analysis/ruleChecks.js";
import type { CrossDocumentInput, CrossDocumentOutput, RawFinding } from "../src/analysis/providers/types.js";

const input: CrossDocumentInput = {
  instruction: "Identify inconsistencies",
  documents: [
    {
      id: "form", name: "form.pdf", format: "pdf", summary: "",
      facts: [
        { field: "document_type", label: "Document type", value: "Loan application form", quote: "Business Loan Application", locator: "p.1" },
        { field: "licence_number", label: "Trade licence no", value: "TL-1", quote: "Trade licence no: TL-1", locator: "p.1" },
        { field: "employees", label: "Number of employees", value: "42", quote: "Number of employees: 42", locator: "p.1" },
        { field: "net_profit", label: "Net profit (FY2025-26)", value: "INR 31,50,000", quote: "Net profit (FY2025-26): INR 31,50,000", locator: "p.1", period: "FY2025-26" },
        { field: "attachments", label: "Attachments listed", value: "trade licence, GST certificate", quote: "Attachments listed: trade licence, GST certificate", locator: "p.2" },
      ],
    },
    {
      id: "lic", name: "licence.txt", format: "txt", summary: "",
      facts: [
        { field: "document_type", label: "Document type", value: "Trade licence", quote: "TRADE LICENCE", locator: "line 1" },
        { field: "licence_number", label: "Licence number", value: "TL-2", quote: "Licence number : TL-2", locator: "line 3" },
        { field: "employees", label: "Employees", value: "38", quote: "Employees: 38", locator: "line 4" },
      ],
    },
    {
      id: "csv", name: "fin.csv", format: "csv", summary: "",
      facts: [
        { field: "document_type", label: "Document type", value: "Financial statements", quote: "company,fiscal_year,metric,value_inr", locator: "row 1" },
        { field: "profit_after_tax", label: "Net profit FY2024-25", value: "2100000", quote: "FY2024-25,net_profit,2100000", locator: "row 3", period: "FY2024-25" },
        { field: "profit_after_tax", label: "Net profit FY2025-26", value: "2450000", quote: "FY2025-26,net_profit,2450000", locator: "row 6", period: "FY2025-26" },
      ],
    },
  ],
};

const finding = (over: Partial<RawFinding> & Pick<RawFinding, "title" | "sources">): RawFinding => ({
  category: "discrepancy", severity: "high", kind: "extracted_fact", detail: "", confidence: 0.9, ...over,
});
const llm = (over: Partial<CrossDocumentOutput>): CrossDocumentOutput => ({ summary: "LLM summary.", findings: [], comparison: [], missing: [], ...over });

describe("withRuleChecks", () => {
  it("keeps one finding per field: the rule's replaces the model's, missed ones are added", () => {
    const merged = withRuleChecks(input, llm({
      findings: [
        finding({
          title: "Licence mismatch",
          sources: [
            { documentId: "form", locator: "p.1", quote: "Trade licence no: TL-1" },
            { documentId: "lic", locator: "line 3", quote: "licence number : TL-2" },
          ],
        }),
      ],
    }));
    const titles = merged.findings.map((f) => f.title);
    expect(titles.filter((t) => /licence/i.test(t))).toEqual(["Trade licence number does not match"]);
    expect(titles).toContain("Employee count differs between documents");
    expect(merged.summary).toMatch(/Rule checks added/);
    expect(merged.comparison.map((r) => r.field)).toEqual(expect.arrayContaining(["licence_number", "employees"]));
  });

  it("never reports two contradictory findings for the same field and documents", () => {
    // the model compared the declared FY2025-26 profit with the FY2024-25 row and quoted differently
    const merged = withRuleChecks(input, llm({
      findings: [
        finding({
          title: "Net profit overstated in the application",
          detail: "Form says INR 31,50,000 but the statements show INR 21,00,000.",
          sources: [
            { documentId: "form", locator: "p.1", quote: "INR 31,50,000" },
            { documentId: "csv", locator: "row 3", quote: "2100000" },
          ],
        }),
        finding({
          title: "Profit after tax differs",
          sources: [
            { documentId: "form", locator: "p.1", quote: "Net profit (FY2025-26): INR 31,50,000" },
            { documentId: "csv", locator: "row 3", quote: "FY2024-25,net_profit,2100000" },
          ],
        }),
        finding({ category: "insight", severity: "info", title: "Profit grew year on year", sources: [{ documentId: "csv", locator: "row 6", quote: "2450000" }] }),
      ],
    }));
    const profit = merged.findings.filter((f) => f.category !== "insight" && /profit/i.test(f.title));
    expect(profit).toHaveLength(1);
    expect(profit[0]!.title).toBe("Declared net profit differs from the financial statements");
    expect(profit[0]!.detail).toContain("24,50,000");
    expect(profit[0]!.detail).not.toContain("21,00,000");
    expect(merged.findings.map((f) => f.title)).toContain("Profit grew year on year");
  });

  it("dedupes comparison rows by canonical field and missing items by what is missing", () => {
    const merged = withRuleChecks(input, llm({
      findings: [
        finding({ category: "missing", severity: "high", title: "Missing GST registration certificate", sources: [{ documentId: "form", locator: "p.2", quote: "GST certificate" }] }),
      ],
      comparison: [
        { field: "number_of_employees", label: "Employees", status: "mismatch", note: null, cells: [] },
        { field: "business_type", label: "Business type", status: "single_source", note: null, cells: [{ documentId: "form", value: "Bakery", quote: null, locator: null }] },
        { field: "empty_row", label: "Nothing", status: "single_source", note: null, cells: [] },
      ],
      missing: [{ item: "GST registration certificate", reason: "Listed but absent.", expectedIn: null, sources: [] }],
    }));
    expect(merged.comparison.filter((r) => r.field.includes("employee"))).toHaveLength(1);
    expect(merged.comparison.map((r) => r.field)).toContain("business_type");
    expect(merged.comparison.map((r) => r.field)).not.toContain("empty_row");
    expect(merged.missing.filter((m) => /gst/i.test(m.item))).toHaveLength(1);
    expect(merged.findings.filter((f) => /gst/i.test(f.title))).toHaveLength(1);
  });

  it("treats an unsigned-form finding as the same missing signature", () => {
    const withSignature: CrossDocumentInput = {
      ...input,
      documents: input.documents.map((d) =>
        d.id === "form"
          ? { ...d, facts: [...d.facts, { field: "signature", label: "Signature", value: "____ (not signed)", quote: "Signature: ____ (not signed)", locator: "p.2" }] }
          : d,
      ),
    };
    const merged = withRuleChecks(withSignature, llm({
      findings: [
        finding({ category: "missing", severity: "high", title: "Unsigned Application Form", sources: [{ documentId: "form", locator: "p.2", quote: "Signature: ____ (not signed)" }] }),
      ],
      missing: [{ item: "Signed application form", reason: "Not signed.", expectedIn: null, sources: [] }],
    }));
    expect(merged.findings.filter((f) => /sign/i.test(f.title))).toHaveLength(1);
    expect(merged.missing.filter((m) => /sign/i.test(m.item))).toEqual([expect.objectContaining({ item: "Applicant signature" })]);
  });

  it("drops a model 'discrepancy' between a registered and a residential address", () => {
    const withKyc: CrossDocumentInput = {
      ...input,
      documents: [
        ...input.documents.map((d) =>
          d.id === "form"
            ? { ...d, facts: [...d.facts, { field: "registered_address", label: "Registered address", value: "14 Lakeview Road", quote: "Registered address: 14 Lakeview Road", locator: "p.1" }] }
            : d,
        ),
        {
          id: "kyc", name: "kyc.md", format: "md", summary: "",
          facts: [{ field: "residential_address", label: "Residential address", value: "22 Hillside Colony", quote: "Residential address: 22 Hillside Colony", locator: "line 5" }],
        },
      ],
    };
    const sources = [
      { documentId: "form", locator: "p.1", quote: "Registered address: 14 Lakeview Road" },
      { documentId: "kyc", locator: "line 5", quote: "Residential address: 22 Hillside Colony" },
    ];
    const merged = withRuleChecks(withKyc, llm({
      findings: [finding({ severity: "medium", title: "Residential Address Mismatch", sources })],
      comparison: [
        {
          field: "residential_address", label: "Residential address", status: "mismatch", note: null,
          cells: sources.map((s) => ({ documentId: s.documentId, value: s.quote.split(": ")[1]!, quote: s.quote, locator: s.locator })),
        },
      ],
    }));
    expect(merged.findings.map((f) => f.title)).not.toContain("Residential Address Mismatch");
    const row = merged.comparison.find((r) => r.field === "residential_address")!;
    expect(row.status).toBe("single_source");
    expect(row.cells.find((c) => c.documentId === "form")!.value).toBeNull();
    expect(row.cells.find((c) => c.documentId === "kyc")!.value).toBe("22 Hillside Colony");
  });

  it("files a fact by its label when the model's field is wrong, and does not call differing dates a match", () => {
    const misfiled: CrossDocumentInput = {
      ...input,
      documents: [
        ...input.documents.map((d) =>
          d.id === "form"
            ? {
                ...d,
                facts: [
                  ...d.facts,
                  { field: "applicant_name", label: "Applicant name", value: "Priya Raman", quote: "Applicant name: Priya Raman", locator: "p.1" },
                  { field: "application_date", label: "Application date", value: "04 November 2026", quote: "Application date: 04 November 2026", locator: "p.1" },
                ],
              }
            : d,
        ),
        {
          id: "bank", name: "bank.png", format: "png", summary: "",
          facts: [
            { field: "applicant_name", label: "Account holder", value: "Northwind Bakery Pvt Ltd", quote: "Account holder: Northwind Bakery Pvt Ltd", locator: "ocr" },
            { field: "application_date", label: "Verification date", value: "07 November 2026", quote: "- Verified by: A. Mehta on 07 November 2026", locator: "ocr" },
            { field: "application_date", label: "Date", value: "06 November 2026", quote: "Date: 06 November 2026", locator: "ocr" },
          ],
        },
      ],
    };
    const merged = withRuleChecks(misfiled, llm({}));
    expect(merged.findings.some((f) => /applicant name/i.test(f.title))).toBe(false);
    const dates = merged.comparison.find((r) => r.field === "application_date")!;
    expect(dates.status).toBe("mismatch");
    expect(dates.cells.find((c) => c.documentId === "bank")!.value).toBe("06 November 2026");
  });

  it("ignores document ids the model made up when deciding coverage", () => {
    const merged = withRuleChecks(input, llm({
      findings: [
        finding({
          title: "Employee numbers inconsistent",
          sources: [
            { documentId: "lic", locator: "line 4", quote: "Employees: 38" },
            { documentId: "doc_that_does_not_exist", locator: "p.1", quote: "Number of employees: 42" },
          ],
        }),
      ],
    }));
    expect(merged.findings.filter((f) => /employee/i.test(f.title))).toEqual([expect.objectContaining({ title: "Employee count differs between documents" })]);
  });

  it("merges title and field variants seen in model output with the rule findings", () => {
    const sample: CrossDocumentInput = {
      instruction: "Identify inconsistencies",
      documents: [
        {
          id: "form", name: "01-loan-application-form.pdf", format: "pdf", summary: "",
          facts: [
            { field: "document_type", label: "Document type", value: "Loan application form", quote: "Business Loan Application", locator: "p.1" },
            { field: "registered_address", label: "Registered address", value: "14 Lakeview Road, Pune 411001", quote: "Registered address: 14 Lakeview Road, Pune 411001", locator: "p.1" },
            { field: "loans_outstanding", label: "Loans outstanding", value: "None", quote: "Existing loans outstanding: None", locator: "p.2" },
            { field: "attachments", label: "Attachments listed", value: "trade licence, GST certificate", quote: "Attachments listed: trade licence, GST certificate", locator: "p.2" },
          ],
        },
        {
          id: "lic", name: "02-trade-licence.txt", format: "txt", summary: "",
          facts: [
            { field: "document_type", label: "Document type", value: "Trade licence", quote: "TRADE LICENCE", locator: "line 1" },
            { field: "premises", label: "Premises", value: "14 Lake View Rd, Pune 411002", quote: "Premises : 14 Lake View Rd, Pune 411002", locator: "line 7" },
          ],
        },
        {
          id: "csv", name: "03-financial-statements.csv", format: "csv", summary: "",
          facts: [
            { field: "document_type", label: "Document type", value: "Financial statements", quote: "company,fiscal_year,metric,value_inr", locator: "row 1" },
            { field: "debt", label: "Debt", value: "1850000", quote: "FY2025-26,total_debt,1850000", locator: "row 7", period: "FY2025-26" },
          ],
        },
        {
          id: "kyc", name: "06-kyc-note.md", format: "md", summary: "",
          facts: [
            { field: "residential_address", label: "Residential address", value: "22 Hillside Colony", quote: "Residential address: 22 Hillside Colony", locator: "line 5" },
            { field: "pending_documents", label: "Pending", value: "GST certificate not yet received", quote: "Outstanding item: GST certificate not yet received", locator: "line 7" },
          ],
        },
      ],
    };
    const merged = withRuleChecks(sample, llm({
      findings: [
        finding({ category: "risk", title: "Existing Loans Not Disclosed", sources: [{ documentId: "form", locator: "p.2", quote: "Existing loans outstanding: None" }] }),
        finding({ category: "discrepancy", title: "GST Certificate Not Received", sources: [{ documentId: "kyc", locator: "line 7", quote: "GST certificate not yet received" }] }),
        finding({
          category: "discrepancy", severity: "medium", title: "Residential Address Mismatch",
          sources: [{ documentId: "kyc", locator: "line 5", quote: "Residential address: 22 Hillside Colony" }, { documentId: "lic", locator: "line 7", quote: "Premises : 14 Lake View Rd, Pune 411002" }],
        }),
        finding({ category: "discrepancy", severity: "medium", title: "Bank Statement Not Provided", sources: [{ documentId: "form", locator: "p.2", quote: "Attachments listed: trade licence, GST certificate" }] }),
        finding({ category: "discrepancy", severity: "medium", title: "Board Resolution Not Provided", sources: [{ documentId: "form", locator: "p.2", quote: "Attachments listed: trade licence, GST certificate" }] }),
      ],
    }));
    const titles = merged.findings.map((f) => f.title);
    expect(titles.filter((t) => /existing loans/i.test(t))).toEqual(['"Existing loans: None" is contradicted by other documents']);
    expect(titles.filter((t) => /gst/i.test(t))).toEqual(["Missing: GST certificate"]);
    expect(titles).not.toContain("Residential Address Mismatch");
    expect(titles).toContain("Registered address and PIN code do not match");
    // a missing document is reported as missing, never as a discrepancy
    expect(titles.filter((t) => /bank statement/i.test(t))).toEqual(["Missing: Bank statement"]);
    expect(merged.findings.find((f) => f.title === "Board Resolution Not Provided")!.category).toBe("missing");
    expect(merged.findings.filter((f) => f.category === "discrepancy" && /not provided|not received|missing/i.test(f.title))).toEqual([]);
  });
});
