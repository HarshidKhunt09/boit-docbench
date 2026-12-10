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
  const elapsed = Math.max(0, now - startedAt);
  const current = STEPS.findIndex((s) => elapsed < s.until);
  const seconds = Math.floor(elapsed / 1000);

  return (
    <div className="stepper">
      <span className="visually-hidden" role="status" aria-live="polite">
        {current === 0 ? `Reading ${documentCount} documents` : STEPS[current]?.label}
      </span>
      <ol className="stepper__list" aria-hidden>
        {STEPS.map((s, i) => {
          const state = i < current ? "done" : i === current ? "active" : "todo";
          return (
            <li key={s.label} className={`stepper__step is-${state}`}>
              <span className="stepper__marker">
                {state === "done" ? (
                  <Check size={12} strokeWidth={2.5} />
                ) : state === "active" ? (
                  <Spinner size={12} />
                ) : null}
              </span>
              <span className="stepper__label">{s.label}</span>
            </li>
          );
        })}
      </ol>
      <span className="stepper__time num" aria-hidden>
        {seconds}s
      </span>
    </div>
  );
}
