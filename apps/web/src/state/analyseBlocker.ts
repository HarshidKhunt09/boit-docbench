import { LIMITS } from "@docbench/shared";

/** The parts of the workbench state that decide whether Analyse can run. */
export interface BlockerInput {
  running: boolean;
  documentCount: number;
  uploadCount: number;
  selectedCount: number;
  instruction: string;
}

/** Why the Analyse button is disabled, as a short footer line (no trailing period), or null when it can run. */
export function analyseBlocker(s: BlockerInput): string | null {
  if (s.running) return "Analysis in progress";
  if (s.documentCount === 0) return "Add at least one document";
  if (s.uploadCount > 0) return "Wait for uploads to finish";
  if (s.selectedCount === 0) return "Select at least one document";
  if (s.selectedCount > LIMITS.maxDocumentsPerAnalysis) {
    return `Select at most ${LIMITS.maxDocumentsPerAnalysis} documents`;
  }
  const len = s.instruction.trim().length;
  if (len < LIMITS.instructionMin) return `Write at least ${LIMITS.instructionMin} characters`;
  if (len > LIMITS.instructionMax) return `Keep it under ${LIMITS.instructionMax.toLocaleString("en-US")} characters`;
  return null;
}
