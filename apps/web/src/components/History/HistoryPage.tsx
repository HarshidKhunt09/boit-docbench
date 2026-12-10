import type { AnalysisListItem } from "@docbench/shared";
import { ChevronRight, History as HistoryIcon } from "lucide-react";
import { formatRelative, plural, providerLabel } from "../../lib/format";
import { PageHeader } from "../Shell/PageHeader";
import { Spinner } from "../ui/Spinner";

/** Past analyses as a table. Opening one shows it on the Case review page; disabled while a run is in progress. */
export function HistoryPage({
  items,
  error,
  currentId,
  loadingId,
  running,
  onOpen,
  onRetry,
}: {
  items: AnalysisListItem[] | null;
  error: string | null;
  currentId: string | null;
  loadingId: string | null;
  running: boolean;
  onOpen: (id: string) => void;
  onRetry: () => void;
}) {
  const latest = items?.[0]?.createdAt;
  const meta = items
    ? latest
      ? [plural(items.length, "analysis", "analyses"), `Last run ${formatRelative(latest)}`]
      : ["Saved automatically after each run"]
    : [error ? "Unavailable" : "Loading"];

  let body;
  if (!items && error) {
    body = (
      <div className="card-body">
        <div className="inline-note inline-note--error" role="alert">
          Couldn't load history. {error}{" "}
          <button type="button" className="link" onClick={onRetry}>
            Retry
          </button>
        </div>
      </div>
    );
  } else if (!items) {
    body = (
      <div className="docs__loading">
        <Spinner size={14} /> Loading history
      </div>
    );
  } else if (items.length === 0) {
    body = (
      <div className="card-body">
        <div className="blank">
          <span className="blank__icon" aria-hidden>
            <HistoryIcon size={20} strokeWidth={1.75} />
          </span>
          <p className="blank__title">No analyses yet</p>
          <p className="blank__body">Run one on the Case review page and its results appear here.</p>
        </div>
      </div>
    );
  } else {
    body = (
      <table className="table history-table">
        <thead>
          <tr>
            <th scope="col" className="history-col-instr">
              Instruction
            </th>
            <th scope="col" className="history-col-num">
              Documents
            </th>
            <th scope="col" className="history-col-num">
              Findings
            </th>
            <th scope="col" className="history-col-analyst">
              Analyst
            </th>
            <th scope="col" className="history-col-when">
              When
            </th>
            <th scope="col" className="history-col-go">
              <span className="visually-hidden">Open</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {items.map((a) => {
            const current = a.id === currentId;
            return (
              <tr key={a.id} className={`history-row${current ? " is-current" : ""}${running ? " is-disabled" : ""}`}>
                <td className="history-col-instr">
                  {/* The whole row is clickable through this button's ::after. */}
                  <button
                    type="button"
                    className="history-open"
                    disabled={running}
                    aria-current={current || undefined}
                    onClick={() => onOpen(a.id)}
                    title={a.instruction}
                  >
                    {a.instruction}
                  </button>
                  <span className="history-sub num">
                    {plural(a.documentCount, "document")} · {plural(a.findingCount, "finding")} · {formatRelative(a.createdAt)}
                  </span>
                </td>
                <td className="history-col-num num">{a.documentCount}</td>
                <td className="history-col-num num">{a.findingCount}</td>
                <td className="history-col-analyst">{providerLabel(a.provider)}</td>
                <td className="history-col-when">{formatRelative(a.createdAt)}</td>
                <td className="history-col-go">
                  {loadingId === a.id ? (
                    <Spinner size={14} label="Opening" />
                  ) : current ? (
                    <span className="tag tag--neutral">Showing</span>
                  ) : (
                    <ChevronRight size={16} strokeWidth={1.75} aria-hidden />
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    );
  }

  return (
    <div className="page">
      <PageHeader title="History" meta={meta} />
      {running && (
        <p className="page-note" role="status">
          <Spinner size={12} /> An analysis is running. Past results open when it finishes.
        </p>
      )}
      <section className="card history" aria-label="Past analyses">
        {body}
      </section>
    </div>
  );
}
