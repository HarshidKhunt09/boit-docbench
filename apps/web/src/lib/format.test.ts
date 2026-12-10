import { describe, expect, it } from "vitest";
import { REJECTION_TEXT, documentLength, formatNumber, plural, rejectionDetail } from "./format";

describe("formatNumber / plural", () => {
  it("groups UI counters in thousands", () => {
    expect(formatNumber(552870)).toBe("552,870");
    expect(formatNumber(17500000)).toBe("17,500,000");
    expect(plural(1234, "page")).toBe("1,234 pages");
    expect(plural(1, "row")).toBe("1 row");
  });
});

describe("rejectionDetail", () => {
  it("prefers the server message and falls back to the generic text", () => {
    expect(rejectionDetail("NO_TEXT", "No readable text was found in the image.")).toBe("No readable text was found in the image.");
    expect(rejectionDetail("NO_TEXT", "  ")).toBe(REJECTION_TEXT.NO_TEXT);
    expect(rejectionDetail("EMPTY_FILE", undefined)).toBe(REJECTION_TEXT.EMPTY_FILE);
  });
});

describe("documentLength", () => {
  it("counts pages for PDFs and characters for everything else", () => {
    expect(documentLength({ format: "pdf", pageCount: 2, charCount: 1033 })).toBe("2 pages");
    expect(documentLength({ format: "csv", pageCount: 1, charCount: 5420 })).toBe("5,420 chars");
    expect(documentLength({ format: "png", pageCount: 1, charCount: 462 })).toBe("462 chars");
  });
});
