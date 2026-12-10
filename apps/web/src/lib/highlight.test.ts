import { describe, expect, it } from "vitest";
import { findQuoteInSegments, findQuoteRange, splitByRange } from "./highlight";

describe("findQuoteRange", () => {
  it("finds an exact quote", () => {
    const text = "Licence number : TL-2024-55821\nLicence holder : Priya R. Raman";
    const r = findQuoteRange(text, "TL-2024-55821");
    expect(r).not.toBeNull();
    expect(text.slice(r!.start, r!.end)).toBe("TL-2024-55821");
  });

  it("tolerates whitespace and case differences", () => {
    const text = "Premises       : 14 Lake View Rd,\n   Pune 411002";
    const r = findQuoteRange(text, "premises : 14 lake view rd, pune 411002");
    expect(r).not.toBeNull();
    expect(text.slice(r!.start, r!.end)).toBe("Premises       : 14 Lake View Rd,\n   Pune 411002");
  });

  it("tolerates curly quotes and dash styles", () => {
    const text = 'Customer said "no loans" – see note';
    const r = findQuoteRange(text, "“no loans” - see");
    expect(r).not.toBeNull();
    expect(text.slice(r!.start, r!.end)).toBe('"no loans" – see');
  });

  it("ignores leading/trailing whitespace in the quote", () => {
    const text = "Annual revenue: INR 2.40 Cr";
    const r = findQuoteRange(text, "  INR 2.40 Cr \n");
    expect(text.slice(r!.start, r!.end)).toBe("INR 2.40 Cr");
  });

  it("returns null when absent or empty", () => {
    expect(findQuoteRange("abc", "xyz")).toBeNull();
    expect(findQuoteRange("abc", "   ")).toBeNull();
  });
});

describe("splitByRange", () => {
  it("splits into plain and highlighted parts", () => {
    expect(splitByRange("hello world", { start: 6, end: 11 })).toEqual([
      { text: "hello ", highlighted: false },
      { text: "world", highlighted: true },
    ]);
    expect(splitByRange("abc", null)).toEqual([{ text: "abc", highlighted: false }]);
  });
});

describe("findQuoteInSegments", () => {
  const segments = [
    { locator: "p.1", text: "Applicant: Priya Raman" },
    { locator: "p.2", text: "Existing loans: None\nApplicant: Priya Raman" },
  ];
  it("prefers the segment with the cited locator", () => {
    expect(findQuoteInSegments(segments, "Priya Raman", "p.2")?.index).toBe(1);
  });
  it("falls back to any segment when the locator is wrong", () => {
    expect(findQuoteInSegments(segments, "existing loans: none", "p.9")?.index).toBe(1);
  });
  it("returns null when no segment contains the quote", () => {
    expect(findQuoteInSegments(segments, "Kestrel Finance")).toBeNull();
  });
});
