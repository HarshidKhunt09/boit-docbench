import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { Spinner } from "../ui/Spinner";

const STEPS = [
  { label: "Reading documents", until: 2500 },
  { label: "Cross-checking", until: 9000 },
  { label: "Verifying citations", until: Infinity },
] as const;

/** One request covers all three phases, so the steps advance on time, not on server events. */
export function ProgressSteps({ startedAt, documentCount }: { startedAt: number; documentCount: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(t);
  }, []);
  const elapsed = now - startedAt;
  const current = STEPS.findIndex((s) => elapsed < s.until);

  return (
    <div className="progress-steps" role="status" aria-live="polite">
      <ol>
        {STEPS.map((s, i) => {
          const state = i < current ? "done" : i === current ? "active" : "todo";
          return (
            <li key={s.label} className={`progress-steps__step is-${state}`}>
              <span className="progress-steps__marker" aria-hidden>
                {state === "done" ? <Check size={11} strokeWidth={3} /> : state === "active" ? <Spinner size={11} /> : i + 1}
              </span>
              {s.label}
              {i === 0 && state === "active" && <span className="muted"> · {documentCount} docs</span>}
            </li>
          );
        })}
      </ol>
      <span className="progress-steps__time num">{(elapsed / 1000).toFixed(0)} s</span>
    </div>
  );
}
