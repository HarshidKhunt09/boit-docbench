import { useId, type KeyboardEvent } from "react";
import { AlertCircle, ArrowRight, X } from "lucide-react";
import { LIMITS } from "@docbench/shared";
import { analyseBlocker, type WorkbenchActions, type WorkbenchState } from "../../state/useWorkbench";
import { Button } from "../ui/Button";
import { Spinner } from "../ui/Spinner";
import { PRESETS } from "./presets";
import { ProgressSteps } from "./ProgressSteps";

const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

export function InstructionPanel({ state, actions }: { state: WorkbenchState; actions: WorkbenchActions }) {
  const id = useId();
  const { instruction, run } = state;
  const running = run.status === "running";
  const blocker = analyseBlocker(state);
  const len = instruction.trim().length;
  const over = len > LIMITS.instructionMax;

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      actions.analyse();
    }
  };

  return (
    <section className="card instruction" aria-labelledby={`${id}-label`}>
      <label id={`${id}-label`} htmlFor={`${id}-ta`} className="instruction__label">
        Instruction
      </label>
      <textarea
        id={`${id}-ta`}
        className="instruction__input"
        rows={3}
        value={instruction}
        disabled={running}
        placeholder="What should DocBench check? e.g. Identify inconsistencies between the application form and supporting documents"
        onChange={(e) => actions.setInstruction(e.target.value)}
        onKeyDown={onKeyDown}
        aria-describedby={`${id}-help ${id}-count`}
      />
      <div className="instruction__presets" role="group" aria-label="Example instructions">
        {PRESETS.map((p) => (
          <button
            key={p.label}
            type="button"
            className={`chip${instruction.trim() === p.text ? " chip--active" : ""}`}
            disabled={running}
            title={p.text}
            onClick={() => actions.setInstruction(p.text)}
          >
            {p.label}
          </button>
        ))}
      </div>
      <div className="instruction__foot">
        {running && run.status === "running" ? (
          <ProgressSteps startedAt={run.startedAt} documentCount={run.request.documentIds.length} />
        ) : (
          <p id={`${id}-help`} className={`instruction__help${blocker ? "" : " is-ready"}`}>
            {blocker ?? `${state.selected.length} document${state.selected.length === 1 ? "" : "s"} selected · ${isMac ? "⌘" : "Ctrl"}+Enter to run`}
          </p>
        )}
        <span id={`${id}-count`} className={`instruction__count num${over ? " is-over" : ""}`}>
          {len}/{LIMITS.instructionMax}
        </span>
        <Button
          variant="primary"
          onClick={actions.analyse}
          disabled={blocker !== null}
          icon={running ? <Spinner size={13} /> : undefined}
        >
          {running ? "Analysing" : "Analyse"}
          {!running && <ArrowRight size={15} aria-hidden />}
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
