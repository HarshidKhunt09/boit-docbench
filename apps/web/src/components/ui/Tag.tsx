import type { ReactNode } from "react";
import { AlertTriangle, Check, Sparkles } from "lucide-react";
import type { FindingKind } from "@docbench/shared";

export type TagTone = "neutral" | "red" | "amber" | "green" | "slate" | "teal";

export function Tag({
  tone = "neutral",
  children,
  title,
  dashed = false,
}: {
  tone?: TagTone;
  children: ReactNode;
  title?: string;
  dashed?: boolean;
}) {
  return (
    <span className={`tag tag--${tone}${dashed ? " tag--dashed" : ""}`} title={title}>
      {children}
    </span>
  );
}

export function KindTag({ kind }: { kind: FindingKind }) {
  return kind === "extracted_fact" ? (
    <Tag title="Stated in a cited document and checked against its text">
      <Check size={11} strokeWidth={2.5} aria-hidden /> Fact
    </Tag>
  ) : (
    <Tag dashed title="A conclusion drawn by comparing the cited facts, such as a mismatch across documents">
      <Sparkles size={11} aria-hidden /> Interpretation
    </Tag>
  );
}

export function UnverifiedTag() {
  return (
    <Tag tone="amber" title="This quote was not found in the stored document text">
      <AlertTriangle size={11} aria-hidden /> Unverified quote
    </Tag>
  );
}

export function Dot({ tone }: { tone: TagTone }) {
  return <span className={`dot dot--${tone}`} aria-hidden />;
}
