import { describe, expect, it } from "vitest";
import { findQuoteInSegments, findQuoteRange, normaliseQuote, parseLocator, preferredSegments, splitByRange } from "./highlight";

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

  it("applies compatibility folding (NFKC-style), unifies dashes and drops invisible characters", () => {
    const text = "Net proﬁt\u00a0for FY 2023\u201124 : ２,40,000";
    const r = findQuoteRange(text, "net profit for fy 2023-24 : 2,40,000");
    expect(r).not.toBeNull();
    expect(text.slice(r!.start, r!.end)).toBe(text);
    expect(findQuoteRange("GST\u200b number", "gst number")).not.toBeNull();
  });

  it("strips wrapping quotes and ellipses from the cited text", () => {
    expect(normaliseQuote("“…Licence number : TL-2024-55821…”")).toBe("licence number : tl-2024-55821");
    expect(normaliseQuote("'...annual revenue'")).toBe("annual revenue");
    const text = "Licence number : TL-2024-55821";
    const r = findQuoteRange(text, '"...Licence number : TL-2024-55821..."');
    expect(text.slice(r!.start, r!.end)).toBe(text);
  });

  it("only matches on token boundaries", () => {
    expect(findQuoteRange("Revenue 17500000", "500000")).toBeNull();
    const text = "Revenue 17500000; loan 500000";
    const r = findQuoteRange(text, "500000");
    expect(r).toEqual({ start: text.length - 6, end: text.length });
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

describe("parseLocator / preferredSegments", () => {
  it("parses line, row and page locators with ranges", () => {
    expect(parseLocator("line 12")).toEqual({ kind: "line", from: 12, to: 12 });
    expect(parseLocator("lines 1–40")).toEqual({ kind: "line", from: 1, to: 40 });
    expect(parseLocator("row 4")).toEqual({ kind: "row", from: 4, to: 4 });
    expect(parseLocator("p.2")).toEqual({ kind: "page", from: 2, to: 2 });
    expect(parseLocator("ocr")).toBeNull();
  });
  it("maps a single line into the segment whose line range contains it", () => {
    const segs = [
      { locator: "lines 1–4", text: "" },
      { locator: "lines 5–9", text: "" },
    ];
    expect(preferredSegments(segs, "line 7")).toEqual([1]);
    expect(preferredSegments(segs, "line 4")).toEqual([0]);
  });
  it("matches rows and pages exactly, and other locators by name", () => {
    const segs = [
      { locator: "row 1", text: "" },
      { locator: "row 12", text: "" },
      { locator: "ocr", text: "" },
    ];
    expect(preferredSegments(segs, "row 1")).toEqual([0]);
    expect(preferredSegments(segs, "OCR")).toEqual([2]);
    expect(preferredSegments(segs, undefined)).toEqual([]);
  });
});

describe("findQuoteInSegments", () => {
  const segments = [
    { locator: "p.1", text: "Applicant: Priya Raman" },
    { locator: "p.2", text: "Existing loans: None\nApplicant: Priya Raman" },
  ];
  it("prefers the segment with the cited locator", () => {
    const m = findQuoteInSegments(segments, "Priya Raman", "p.2");
    expect(m?.index).toBe(1);
    expect(m?.ranges.get(1)).toEqual({ start: 32, end: 43 });
  });
  it("maps a 'line N' citation into its 'lines A–B' segment", () => {
    const txt = [
      { locator: "lines 1–3", text: "Name : Priya\nCity : Pune\nStatus : Active" },
      { locator: "lines 4–6", text: "Note\nCity : Pune\nEnd" },
    ];
    expect(findQuoteInSegments(txt, "City : Pune", "line 5")?.index).toBe(1);
    expect(findQuoteInSegments(txt, "City : Pune", "line 2")?.index).toBe(0);
  });
  it("picks the occurrence nearest to the cited segment when not inside it", () => {
    const rows = [
      { locator: "row 1", text: "Total, 100" },
      { locator: "row 2", text: "x" },
      { locator: "row 3", text: "y" },
      { locator: "row 4", text: "Total, 100" },
      { locator: "row 5", text: "z" },
    ];
    expect(findQuoteInSegments(rows, "Total, 100", "row 5")?.index).toBe(3);
  });
  it("matches a quote that spans a segment boundary", () => {
    const segs = [
      { locator: "line 1", text: "Outstanding loans:" },
      { locator: "line 2", text: "INR 12,00,000 with HDFC" },
    ];
    const m = findQuoteInSegments(segs, "loans: INR 12,00,000", "line 1");
    expect(m?.index).toBe(0);
    expect(m?.ranges.get(0)).toEqual({ start: 12, end: 18 });
    expect(m?.ranges.get(1)).toEqual({ start: 0, end: 13 });
  });
  it("respects token boundaries across the document", () => {
    const segs = [
      { locator: "row 2", text: "Revenue, 17500000" },
      { locator: "row 3", text: "Loan, 500000" },
    ];
    expect(findQuoteInSegments(segs, "500000", "row 2")?.index).toBe(1);
  });
  it("falls back to any segment when the locator is wrong", () => {
    expect(findQuoteInSegments(segments, "existing loans: none", "p.9")?.index).toBe(1);
  });
  it("returns null when no segment contains the quote", () => {
    expect(findQuoteInSegments(segments, "Kestrel Finance")).toBeNull();
  });
});
