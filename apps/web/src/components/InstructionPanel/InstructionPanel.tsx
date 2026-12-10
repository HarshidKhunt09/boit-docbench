import { useId, useLayoutEffect, useRef, type KeyboardEvent } from "react";
import { AlertCircle, X } from "lucide-react";
import { LIMITS } from "@docbench/shared";
import { analyseBlocker, type WorkbenchActions, type WorkbenchState } from "../../state/useWorkbench";
import { Button } from "../ui/Button";
import { Spinner } from "../ui/Spinner";
import { PRESETS } from "./presets";
import { ProgressSteps } from "./ProgressSteps";

const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

export function InstructionPanel({ state, actions }: { state: WorkbenchState; actions: WorkbenchActions }) {
  const id = useId();
  const ta = useRef<HTMLTextAreaElement>(null);
  const { instruction, run } = state;
  const running = run.status === "running";
  const blocker = analyseBlocker(state);
  const len = instruction.trim().length;
  const over = len > LIMITS.instructionMax;
  const n = state.selected.length;

  // Auto-grow between 3 and ~10 lines.
  useLayoutEffect(() => {
    const el = ta.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight + 2, 240)}px`;
  }, [instruction]);

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      actions.analyse();
    }
  };

  return (
    <section className={`composer${running ? " is-running" : ""}`} aria-labelledby={`${id}-label`}>
      <label id={`${id}-label`} htmlFor={`${id}-ta`} className="visually-hidden">
        Instruction
      </label>
      <textarea
        ref={ta}
        id={`${id}-ta`}
        className="composer__input"
        rows={3}
        value={instruction}
        disabled={running}
        placeholder="Describe the check, e.g. “Identify inconsistencies between the application form and supporting documents”"
        onChange={(e) => actions.setInstruction(e.target.value)}
        onKeyDown={onKeyDown}
        aria-describedby={`${id}-help ${id}-count`}
      />
      <div className="composer__presets" role="group" aria-label="Example instructions">
        <span className="composer__try">Try</span>
        {PRESETS.map((p) => (
          <button
            key={p.label}
            type="button"
            className={`chip${instruction.trim() === p.text ? " is-active" : ""}`}
            disabled={running}
            title={p.text}
            aria-pressed={instruction.trim() === p.text}
            onClick={() => {
              actions.setInstruction(p.text);
              ta.current?.focus();
            }}
          >
            {p.label}
          </button>
        ))}
      </div>
      <div className="composer__foot">
        {running && run.status === "running" ? (
          <ProgressSteps startedAt={run.startedAt} documentCount={run.request.documentIds.length} />
        ) : (
          <p id={`${id}-help`} className={`composer__help${blocker ? " is-blocked" : ""}`}>
            {blocker ?? (
              <>
                Analysing <strong>{n} document{n === 1 ? "" : "s"}</strong>
              </>
            )}
          </p>
        )}
        <span id={`${id}-count`} className={`composer__count num${over ? " is-over" : ""}`} aria-label={`${len} of ${LIMITS.instructionMax} characters`}>
          {len}/{LIMITS.instructionMax}
        </span>
        {!running && (
          <kbd className="kbd" title="Run with keyboard">
            {isMac ? "⌘" : "Ctrl"} ↵
          </kbd>
        )}
        <Button variant="primary" onClick={actions.analyse} disabled={blocker !== null} icon={running ? <Spinner size={13} /> : undefined}>
          {running ? "Analysing…" : "Analyse"}
        </Button>
      </div>
      {run.status === "error" && (
        <div className="error-box" role="alert">
          <AlertCircle size={16} className="error-box__icon" aria-hidden />
          <div className="error-box__body">
            <p className="error-box__title">Analysis failed</p>
            <p>{run.error.message}</p>
            <code className="error-box__code">{run.error.code}</code>
          </div>
          <div className="error-box__actions">
            <Button size="sm" variant="secondary" onClick={actions.retry}>
              Retry
            </Button>
            <button type="button" className="icon-btn" aria-label="Dismiss error" onClick={actions.dismissError}>
              <X size={14} aria-hidden />
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
