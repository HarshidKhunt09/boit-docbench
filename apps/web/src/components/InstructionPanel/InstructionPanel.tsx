import { useId, useLayoutEffect, useRef, type KeyboardEvent } from "react";
import { AlertCircle, FileText, Info, X } from "lucide-react";
import { LIMITS } from "@docbench/shared";
import { analyseBlocker, type WorkbenchActions, type WorkbenchState } from "../../state/useWorkbench";
import { formatNumber } from "../../lib/format";
import { Button } from "../ui/Button";
import { Spinner } from "../ui/Spinner";
import { PRESETS } from "./presets";
import { ProgressSteps } from "./ProgressSteps";

const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
const MAX_HEIGHT = 240;

/** Short footer copy for why Analyse is disabled. The placeholder already says what to write. */
function helperText(state: WorkbenchState, blocker: string): string {
  const len = state.instruction.trim().length;
  if (state.documents.length > 0 && state.uploads.length === 0 && state.selected.length > 0 && len < LIMITS.instructionMin) {
    return `Write at least ${LIMITS.instructionMin} characters`;
  }
  return blocker.replace(/\.$/, "");
}

export function InstructionPanel({ state, actions }: { state: WorkbenchState; actions: WorkbenchActions }) {
  const id = useId();
  const ta = useRef<HTMLTextAreaElement>(null);
  const { instruction, run } = state;
  const running = run.status === "running";
  const blocker = analyseBlocker(state);
  const len = instruction.trim().length;
  const over = len > LIMITS.instructionMax;
  const n = state.selected.length;

  // Auto-grow from 3 rows up to MAX_HEIGHT, then scroll.
  useLayoutEffect(() => {
    const el = ta.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, MAX_HEIGHT)}px`;
    el.style.overflowY = el.scrollHeight > MAX_HEIGHT ? "auto" : "hidden";
  }, [instruction]);

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      actions.analyse();
    }
  };

  return (
    <section className={`card composer${running ? " is-running" : ""}`} aria-labelledby={`${id}-label`}>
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
        placeholder="Describe what to check, e.g. “Identify inconsistencies between the application form and supporting documents”"
        onChange={(e) => actions.setInstruction(e.target.value)}
        onKeyDown={onKeyDown}
        aria-describedby={`${id}-help ${id}-count`}
      />

      <div className="composer__presets" role="group" aria-label="Example instructions">
        <span className="composer__try" aria-hidden>
          Try
        </span>
        {PRESETS.map((p) => {
          const on = instruction.trim() === p.text;
          return (
            <button
              key={p.label}
              type="button"
              className={`chip${on ? " is-active" : ""}`}
              disabled={running}
              title={p.text}
              aria-pressed={on}
              onClick={() => {
                actions.setInstruction(p.text);
                ta.current?.focus();
              }}
            >
              {p.label}
            </button>
          );
        })}
      </div>

      <div className="composer__foot">
        {run.status === "running" ? (
          <ProgressSteps startedAt={run.startedAt} documentCount={run.request.documentIds.length} />
        ) : (
          <p id={`${id}-help`} className={`composer__help${blocker ? " is-blocked" : ""}`}>
            {blocker ? (
              <>
                <Info size={16} strokeWidth={1.75} aria-hidden />
                <span>{helperText(state, blocker)}</span>
              </>
            ) : (
              <>
                <FileText size={16} strokeWidth={1.75} aria-hidden />
                <span>
                  Analysing{" "}
                  <strong className="num">
                    {n} document{n === 1 ? "" : "s"}
                  </strong>
                </span>
              </>
            )}
          </p>
        )}
        <div className="composer__actions">
          {!running && (
            <>
              <span
                id={`${id}-count`}
                className={`composer__count num${over ? " is-over" : ""}`}
                aria-label={`${len} of ${LIMITS.instructionMax} characters`}
              >
                {formatNumber(len)} / {formatNumber(LIMITS.instructionMax)}
              </span>
              <span className="composer__kbd" title="Run from the keyboard" aria-hidden>
                <kbd>{isMac ? "⌘" : "Ctrl"}</kbd>
                <kbd>↵</kbd>
              </span>
            </>
          )}
          <Button
            variant="primary"
            className="composer__submit"
            onClick={actions.analyse}
            disabled={blocker !== null}
            icon={running ? <Spinner size={14} /> : undefined}
          >
            {running ? "Analysing…" : "Analyse"}
          </Button>
        </div>
      </div>

      {run.status === "error" && (
        <div className="error-box" role="alert">
          <AlertCircle size={16} strokeWidth={1.75} className="error-box__icon" aria-hidden />
          <div className="error-box__body">
            <p className="error-box__title">Analysis failed</p>
            <p className="error-box__msg">{run.error.message}</p>
            <code className="error-box__code">{run.error.code}</code>
          </div>
          <div className="error-box__actions">
            <Button size="sm" variant="secondary" onClick={actions.retry}>
              Retry
            </Button>
            <button type="button" className="icon-btn" aria-label="Dismiss error" onClick={actions.dismissError}>
              <X size={16} strokeWidth={1.75} aria-hidden />
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
