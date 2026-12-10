import { describe, expect, it } from "vitest";
import { existsSync, statSync } from "node:fs";
import type { RejectionCode } from "@docbench/shared";
import { createDocumentRepo } from "../src/db/repositories.js";
import { openDatabase } from "../src/db/client.js";
import { createExtractors } from "../src/ingestion/extractors/index.js";
import { ingestFile } from "../src/ingestion/ingest.js";
import { RejectionError, sanitizeFileName, validateFile } from "../src/ingestion/validate.js";
import { offlineOcr, readSample, samplePath } from "./helpers.js";

const TEN_MB = 10 * 1024 * 1024;

describe("sanitizeFileName", () => {
  it("strips paths, including percent-encoded traversal", () => {
    expect(sanitizeFileName("..%2F..%2Fetc%2Fpasswd.txt")).toBe("passwd.txt");
    expect(sanitizeFileName("report%252Ffinal.pdf")).toBe("report%2Ffinal.pdf");
    expect(sanitizeFileName("Q3%20results%.pdf")).toBe("Q3%20results%.pdf");
    expect(sanitizeFileName("Q3%20results.pdf")).toBe("Q3 results.pdf");
    expect(sanitizeFileName("../../etc/passwd")).toBe("passwd");
    expect(sanitizeFileName("C:\\Users\\x\\report.pdf")).toBe("report.pdf");
  });
  it("removes control and reserved characters and caps the length", () => {
    expect(sanitizeFileName("bad\u0000na<me>.csv")).toBe("badna_me_.csv");
    const long = sanitizeFileName(`${"a".repeat(300)}.pdf`);
    expect(long.length).toBe(120);
    expect(long.endsWith(".pdf")).toBe(true);
  });
  it("never returns an empty name", () => {
    expect(sanitizeFileName("...")).toBe("unnamed-file");
  });
});

describe("validateFile", () => {
  const reject = async (name: string, buf: Buffer, size = buf.length): Promise<RejectionError> => {
    try {
      await validateFile(name, buf, size, TEN_MB);
    } catch (e) {
      if (e instanceof RejectionError) return e;
      throw e;
    }
    throw new Error("expected a rejection");
  };

  it("accepts real PDFs, images and UTF-8 text", async () => {
    expect((await validateFile("a.pdf", readSample("valid/01-loan-application-form.pdf"), 10, TEN_MB)).format).toBe("pdf");
    expect((await validateFile("a.png", readSample("valid/04-bank-statement-scan.png"), 10, TEN_MB)).mimeType).toBe("image/png");
    expect((await validateFile("a.jpeg", readSample("valid/04b-bank-statement-scan.jpg"), 10, TEN_MB)).format).toBe("jpg");
    const text = await validateFile("a.md", Buffer.from("\uFEFF# Héllo"), 10, TEN_MB);
    expect(text.text).toBe("# Héllo");
  });

  it("rejects a PNG renamed to .txt as a type mismatch", async () => {
    const e = await reject("scan.txt", readSample("valid/04-bank-statement-scan.png"));
    expect(e.code).toBe("TYPE_MISMATCH");
    expect(e.message).toMatch(/PNG/);
  });

  it("rejects invalid UTF-8 text", async () => {
    expect((await reject("x.csv", Buffer.from([0x61, 0xff, 0xfe, 0x62]))).code).toBe("TYPE_MISMATCH");
  });

  it("rejects a file over the size limit by its real size", async () => {
    const e = await reject("big.txt", Buffer.alloc(0), 25 * 1024 * 1024);
    expect(e.code).toBe("FILE_TOO_LARGE");
    expect(e.message).toContain("25.0 MB");
  });
});

describe("every invalid sample is rejected with a specific reason", () => {
  const expected: Array<[string, RejectionCode, RegExp]> = [
    ["empty-file.pdf", "EMPTY_FILE", /empty/],
    ["fake-pdf-actually-text.pdf", "TYPE_MISMATCH", /not a PDF.*plain text/],
    ["corrupted-truncated.pdf", "UNREADABLE", /corrupted or truncated/],
    ["unsupported-archive.zip", "UNSUPPORTED_TYPE", /\.zip/],
    ["binary-renamed.txt", "TYPE_MISMATCH", /binary data/],
    ["malformed.csv", "UNREADABLE", /CSV could not be parsed/],
    ["too-large-25mb.txt", "FILE_TOO_LARGE", /limit is 10 MB/],
  ];
  const deps = {
    documents: createDocumentRepo(openDatabase(":memory:")),
    extractors: createExtractors(offlineOcr),
    maxFileBytes: TEN_MB,
    maxFiles: 10,
  };

  it.each(expected)("%s -> %s", async (name, code, message) => {
    const rel = `invalid/${name}`;
    if (!existsSync(samplePath(rel))) throw new Error(`missing sample ${rel}; run python3 test-files/generate.py test-files`);
    const size = statSync(samplePath(rel)).size;
    const buffer = size > TEN_MB ? Buffer.alloc(0) : readSample(rel);
    const outcome = await ingestFile(deps, { originalName: name, buffer, size });
    expect(outcome.ok).toBe(false);
    if (!outcome.ok) {
      expect(outcome.rejected.code).toBe(code);
      expect(outcome.rejected.message).toMatch(message);
      expect(outcome.rejected.fileName).toBe(name);
    }
  });

  it("blank-unreadable-image.png -> NO_TEXT", async () => {
    const outcome = await ingestFile(deps, { originalName: "blank-unreadable-image.png", buffer: readSample("invalid/blank-unreadable-image.png"), size: 2785 });
    expect(outcome.ok ? null : outcome.rejected.code).toBe("NO_TEXT");
  });

  it("files beyond the per-request limit -> TOO_MANY_FILES", async () => {
    const outcome = await ingestFile(deps, { originalName: "a.txt", buffer: Buffer.from("hello"), size: 5, overLimit: true });
    expect(outcome.ok ? null : outcome.rejected.code).toBe("TOO_MANY_FILES");
  });

  it("the path-traversal sample is stored under a safe name", async () => {
    const outcome = await ingestFile(deps, {
      originalName: "..%2F..%2Fetc%2Fpasswd.txt",
      buffer: readSample("invalid/..%2F..%2Fetc%2Fpasswd.txt"),
      size: 51,
    });
    expect(outcome.ok && outcome.document.originalName).toBe("passwd.txt");
  });
});
