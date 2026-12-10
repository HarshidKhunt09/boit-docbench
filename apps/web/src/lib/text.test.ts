import { describe, expect, it } from "vitest";
import { baseName, displayLocator, splitUnbreakable } from "./text";

describe("splitUnbreakable", () => {
  it("keeps file names and FY labels together", () => {
    const parts = splitUnbreakable("01-loan-application-form.pdf states revenue for FY2025-26; see 03-financial-statements.csv.");
    expect(parts.filter((p) => p.keep).map((p) => p.text)).toEqual([
      "01-loan-application-form.pdf",
      "FY2025-26",
      "03-financial-statements.csv",
    ]);
    expect(parts.map((p) => p.text).join("")).toBe(
      "01-loan-application-form.pdf states revenue for FY2025-26; see 03-financial-statements.csv.",
    );
  });

  it("returns plain text untouched", () => {
    expect(splitUnbreakable("No names here")).toEqual([{ text: "No names here", keep: false }]);
  });
});

describe("baseName / displayLocator", () => {
  it("drops a short extension", () => {
    expect(baseName("04-bank-statement-scan.png")).toBe("04-bank-statement-scan");
    expect(baseName("README")).toBe("README");
  });
  it("shows OCR locators as Scan", () => {
    expect(displayLocator("ocr")).toBe("Scan");
    expect(displayLocator("p.2")).toBe("p.2");
  });
});
