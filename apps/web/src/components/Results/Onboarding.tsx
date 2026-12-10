import { GitCompareArrows, ListChecks, Quote, ScanText } from "lucide-react";

const PIPELINE = [
  { icon: ScanText, title: "Extract text", body: "PDFs, scans and sheets" },
  { icon: ListChecks, title: "Per-document facts", body: "Values from each file" },
  { icon: GitCompareArrows, title: "Cross-check", body: "Compares across files" },
  { icon: Quote, title: "Verify citations", body: "Checks every quote" },
] as const;

const RESULT_TABS = ["Summary", "Discrepancies", "Comparison", "Missing info", "Key values"] as const;

/** Empty state before the first run: what an analysis does, and what comes back. */
export function Onboarding({ hasDocuments }: { hasDocuments: boolean }) {
  return (
    <section className="card intro" aria-labelledby="intro-heading">
      <div className="intro__head">
        <h2 id="intro-heading" className="intro__title">
          {hasDocuments ? "Run your first check" : "How an analysis works"}
        </h2>
        <p className="intro__body">
          {hasDocuments
            ? "Describe what to check above and press Analyse. Every finding links back to the exact quote it came from."
            : "Each document is read on its own, then cross-checked against the others. Every finding links back to the exact quote it came from."}
        </p>
      </div>

      <ol className="intro__steps" aria-label="What an analysis does">
        {PIPELINE.map(({ icon: Icon, title, body }) => (
          <li key={title} className="intro__step">
            <span className="intro__icon" aria-hidden>
              <Icon size={16} strokeWidth={1.75} />
            </span>
            <span className="intro__step-text">
              <span className="intro__step-title">{title}</span>
              <span className="intro__step-body">{body}</span>
            </span>
          </li>
        ))}
      </ol>

      <div className="intro__preview">
        <span className="intro__preview-label">Results open in</span>
        <ul className="intro__tabs" aria-label="Result tabs">
          {RESULT_TABS.map((t) => (
            <li key={t} className="tag tag--neutral">
              {t}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
