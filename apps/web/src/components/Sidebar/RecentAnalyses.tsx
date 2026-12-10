import type { AnalysisListItem } from "@docbench/shared";
import { formatRelative } from "../../lib/format";
import { Spinner } from "../ui/Spinner";

export function RecentAnalyses({
  items,
  error,
  currentId,
  loadingId,
  disabled,
  onOpen,
}: {
  items: AnalysisListItem[] | null;
  error: string | null;
  currentId: string | null;
  loadingId: string | null;
  /** True while an analysis runs: the run owns the results area until it finishes. */
  disabled: boolean;
  onOpen: (id: string) => void;
}) {
  if (error && !items) return <p className="side-note">History unavailable.</p>;
  if (!items) return <p className="side-note">Loading…</p>;
  if (items.length === 0) return <p className="side-note">Runs appear here after you analyse.</p>;
  return (
    <>
      {disabled && <p className="side-note recent__note">Available when the current analysis finishes.</p>}
      <ul className={`recent${disabled ? " is-disabled" : ""}`}>
        {items.slice(0, 12).map((a) => (
          <li key={a.id}>
            <button
              type="button"
              className={`recent__item${a.id === currentId ? " is-current" : ""}`}
              onClick={() => onOpen(a.id)}
              disabled={disabled}
              aria-current={a.id === currentId || undefined}
              title={a.instruction}
            >
              <span className="recent__title">{a.instruction}</span>
              <span className="recent__meta">
                <span>{formatRelative(a.createdAt)}</span>
                <span className="num">{a.findingCount} findings</span>
                {loadingId === a.id && <Spinner size={10} />}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
