import { describe, expect, it } from "vitest";
import { displayName, displayNameStart, toSentenceCase } from "../src/lib/text.js";

describe("toSentenceCase", () => {
  it.each([
    ["Existing Loans Not Disclosed", "Existing loans not disclosed"],
    ["Trade Licence Number", "Trade licence number"],
    ["Document Type", "Document type"],
    ["GST Certificate Not Received", "GST certificate not received"],
    ["Revenue FY2025-26 Differs From Audited Figures", "Revenue FY2025-26 differs from audited figures"],
    ["Residential Address Mismatch", "Residential address mismatch"],
    ["KYC Note Mentions Outstanding PAN", "KYC note mentions outstanding PAN"],
    ['"Existing loans: None" is contradicted by other documents', '"Existing loans: None" is contradicted by other documents'],
    ["Applicant name spelled differently across documents", "Applicant name spelled differently across documents"],
    ["Declared revenue differs from Northwind Bakery Pvt Ltd statements", "Declared revenue differs from Northwind Bakery Pvt Ltd statements"],
    ["Net profit FY2024-25", "Net profit FY2024-25"],
    ["Licence Number TL-2024-55812 Mismatch", "Licence number TL-2024-55812 mismatch"],
    ["revenue", "Revenue"],
  ])("%s -> %s", (input, expected) => {
    expect(toSentenceCase(input)).toBe(expected);
  });
});

describe("displayName", () => {
  it.each([
    ["01-loan-application-form.pdf", "loan application form"],
    ["02-trade-licence.txt", "trade licence"],
    ["03-financial-statements.csv", "financial statements"],
    ["04b-bank-statement-scan.jpg", "bank statement scan"],
    ["06-kyc-note.md", "KYC note"],
    ["Q3 report.pdf", "Q3 report"],
    ["2024.pdf", "2024"],
  ])("%s -> %s", (input, expected) => {
    expect(displayName(input)).toBe(expected);
  });

  it("capitalises the first letter at the start of a sentence", () => {
    expect(displayNameStart("01-loan-application-form.pdf")).toBe("Loan application form");
    expect(displayNameStart("06-kyc-note.md")).toBe("KYC note");
  });
});
