import Papa from "papaparse";
import { RejectionError } from "../validate.js";
import type { Extractor } from "./types.js";

export const extractCsv: Extractor = async ({ text }) => {
  const source = (text ?? "").trim();
  if (!source) throw new RejectionError("NO_TEXT", "The CSV file contains no rows.");
  const parsed = Papa.parse<string[]>(source, { skipEmptyLines: true });
  // a single-column CSV has no delimiter to detect; Papa then falls back to "," which is right
  const fatal = parsed.errors.find((e) => e.type === "Quotes" || (e.type === "Delimiter" && e.code !== "UndetectableDelimiter"));
  if (fatal) {
    const row = typeof fatal.row === "number" ? ` near row ${fatal.row + 1}` : "";
    throw new RejectionError("UNREADABLE", `The CSV could not be parsed${row}: ${fatal.message.toLowerCase()}.`);
  }
  const rows = parsed.data;
  const width = rows[0]?.length ?? 0;
  const warnings: string[] = [];
  const ragged = rows.filter((r) => r.length !== width).length;
  if (ragged > 0) warnings.push(`${ragged} row(s) have a different number of columns than the header.`);
  if (rows.length < 2) warnings.push("The CSV has a header but no data rows.");
  const units = rows.map((cells, i) => ({
    locator: `row ${i + 1}`,
    segmentKey: `row ${i + 1}`,
    // canonical, quote-safe serialisation of the row
    text: Papa.unparse([cells], { newline: "\n" }),
  }));
  return { pageCount: 1, units, warnings };
};
