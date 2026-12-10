import { existsSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * The 25 MB oversized-file sample is git-ignored to keep the repo small.
 * Recreate it before the suite runs so a fresh clone needs no manual step
 * (same content as test-files/generate.py produces).
 */
export default function setup(): void {
  const file = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    "../../../test-files/invalid/too-large-25mb.txt",
  );
  if (existsSync(file)) return;
  const line = "x".repeat(1023) + "\n";
  writeFileSync(file, line.repeat(25 * 1024));
}
