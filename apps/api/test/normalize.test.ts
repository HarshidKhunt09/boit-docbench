import { describe, expect, it } from "vitest";
import {
  compareAddresses,
  compareCompanies,
  compareNames,
  formatInr,
  isTransposition,
  normalizeText,
  parseAmount,
  parseCount,
  parseDate,
} from "../src/lib/normalize.js";

describe("normalisation", () => {
  it("parses Indian-format amounts and units", () => {
    expect(parseAmount("INR 2,40,00,000")).toBe(24_000_000);
    expect(parseAmount("₹1.92 Cr")).toBe(19_200_000);
    expect(parseAmount("Rs. 5 lakh")).toBe(500_000);
    expect(parseAmount("19200000")).toBe(19_200_000);
    expect(parseAmount("None")).toBe(0);
    expect(parseAmount("not a number")).toBeNull();
    expect(formatInr(24_000_000)).toBe("INR 2,40,00,000 (₹2.40 Cr)");
  });

  it("reads accounting negatives and unit plurals, and refuses things that are not INR amounts", () => {
    expect(parseAmount("(2,00,000)")).toBe(-200_000);
    expect(parseAmount("INR (2,00,000)")).toBe(-200_000);
    expect(parseAmount("-2,00,000")).toBe(-200_000);
    expect(parseAmount("12 lakhs")).toBe(1_200_000);
    expect(parseAmount("2 crores")).toBe(20_000_000);
    expect(parseAmount("12 months")).toBeNull();
    expect(parseAmount("38")).toBeNull();
    expect(parseAmount("Rs 38")).toBe(38);
    expect(parseAmount("USD 50,000")).toBeNull();
    expect(parseAmount("$1.2 million")).toBeNull();
    expect(parseAmount("€ 9,000")).toBeNull();
    expect(parseAmount("INR 41,50,000 (USD 50,000)")).toBe(4_150_000);
    expect(parseCount("42")).toBe(42);
    expect(parseCount("38 employees")).toBe(38);
    expect(parseCount("1,200")).toBe(1_200);
    expect(parseCount("none")).toBeNull();
  });

  it("parses common date formats to ISO", () => {
    expect(parseDate("04 November 2026")).toBe("2026-11-04");
    expect(parseDate("31 March 2026")).toBe("2026-03-31");
    expect(parseDate("15 Sep 2026  EMI - Kestrel Finance")).toBe("2026-09-15");
    expect(parseDate("04/11/2026")).toBe("2026-11-04");
    expect(parseDate("2026-11-04")).toBe("2026-11-04");
    expect(parseDate("no date")).toBeNull();
  });

  it("classifies name, company and address variants", () => {
    expect(compareNames("Priya Raman", "Priya Raman")).toBe("match");
    expect(compareNames("Priya Raman", "Priya R. Raman")).toBe("partial");
    expect(compareNames("Priya Raman", "Anil Kumar")).toBe("mismatch");
    expect(compareCompanies("Northwind Bakery Pvt Ltd", "Northwind Bakeries Pvt Ltd")).toBe("partial");
    expect(compareCompanies("Northwind Bakery Pvt Ltd", "Harbor Lane Foods Ltd")).toBe("mismatch");
    expect(compareAddresses("14 Lakeview Road, Pune 411001", "14 Lake View Rd, Pune 411002")).toBe("mismatch");
    expect(compareAddresses("14 Lakeview Road, Pune 411001", "14 Lake View Rd, Pune 411001")).toBe("match");
    expect(isTransposition("TL-2024-55812", "TL-2024-55821")).toBe(true);
  });

  it("normalises quotes, dashes, case and whitespace for matching", () => {
    expect(normalizeText("  “Valid   until”\n— 31 March ")).toBe('"valid until" - 31 march');
  });
});
