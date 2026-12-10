import { ChevronRight } from "lucide-react";

const PIPELINE = ["Extract text", "Per-document facts", "Cross-check", "Verify citations"] as const;
const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

/** Empty state before the first run: what happens, and a faint preview of what comes back. */
export function Onboarding({ hasDocuments }: { hasDocuments: boolean }) {
  return (
    <section className="card intro" aria-labelledby="intro-heading">
      <div className="intro__text">
        <h2 id="intro-heading" className="intro__title">
          {hasDocuments ? "Ready when you are" : "Add the case file to begin"}
        </h2>
        <p className="intro__body">
          {hasDocuments ? (
            <>
              Choose a check above and press Analyse
              <span className="kbd-hint">
                , or <kbd className="kbd">{isMac ? "⌘" : "Ctrl"} ↵</kbd>
              </span>
              . Every finding links back to the exact quote it came from.
            </>
          ) : (
            <>
              Drop PDFs, text, CSVs or scans into the documents panel. The sample loan case is in <code>test-files/valid</code>.
            </>
          )}
        </p>
        <ol className="intro__pipeline" aria-label="What an analysis does">
          {PIPELINE.map((step, i) => (
            <li key={step}>
              {step}
              {i < PIPELINE.length - 1 && <ChevronRight size={12} aria-hidden />}
            </li>
          ))}
        </ol>
      </div>
      <div className="preview" aria-hidden>
        <div className="preview__tabs">
          <span className="is-on">Summary</span>
          <span>Discrepancies</span>
          <span>Comparison</span>
          <span>Missing info</span>
          <span>Key values</span>
        </div>
        {[72, 58, 64].map((w, i) => (
          <div key={i} className="preview__row">
            <span className="preview__dot" />
            <span className="ghost" style={{ width: `${w}%` }} />
            <span className="ghost ghost--tag" />
            <span className="ghost ghost--chip" />
          </div>
        ))}
      </div>
    </section>
  );
}
