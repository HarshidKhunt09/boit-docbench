import { Fragment, type ReactNode } from "react";
import { Upload } from "lucide-react";
import type { WorkbenchState } from "../state/useWorkbench";
import { formatRelative, plural } from "../lib/format";

/** Most recent run: the open result, or the newest entry in the history list. */
function lastAnalysedAt(state: WorkbenchState): string | null {
  const times = [state.result?.createdAt, ...(state.history ?? []).map((h) => h.createdAt)].filter(
    (t): t is string => !!t && !Number.isNaN(Date.parse(t)),
  );
  if (times.length === 0) return null;
  return times.reduce((a, b) => (Date.parse(a) >= Date.parse(b) ? a : b));
}

/** Page title row. "Upload documents" reuses the sidebar's file input. */
export function CaseHeader({ state }: { state: WorkbenchState }) {
  const last = lastAnalysedAt(state);
  const meta: ReactNode[] = [
    plural(state.documents.length, "document"),
    `${state.selected.length} selected`,
    last ? `Last analysed ${formatRelative(last)}` : "Not analysed yet",
  ];

  return (
    <header className="case-head">
      <h1 className="case-head__title">Case review</h1>
      <p className="case-head__meta">
        {meta.map((m, i) => (
          <Fragment key={i}>
            {i > 0 && (
              <span className="case-head__sep" aria-hidden>
                ·
              </span>
            )}
            <span className="num">{m}</span>
          </Fragment>
        ))}
      </p>
      <label
        htmlFor="file-input"
        className="btn btn--primary case-head__action"
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            document.getElementById("file-input")?.click();
          }
        }}
      >
        <Upload size={16} strokeWidth={1.75} aria-hidden /> Upload documents
      </label>
    </header>
  );
}
