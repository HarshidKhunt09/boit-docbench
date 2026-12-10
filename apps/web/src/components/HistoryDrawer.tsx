import { useEffect, useRef, useState } from "react";
import { Clock, X } from "lucide-react";
import type { AnalysisListItem } from "@docbench/shared";
import { formatDateTime, plural } from "../lib/format";
import { EmptyState } from "./ui/EmptyState";
import { Spinner } from "./ui/Spinner";

export function HistoryDrawer({
  items,
  error,
  currentId,
  loadingId,
  onOpen,
  onClose,
  onRetry,
}: {
  items: AnalysisListItem[] | null;
  error: string | null;
  currentId: string | null;
  loadingId: string | null;
  onOpen: (id: string) => Promise<string | null>;
  onClose: () => void;
  onRetry: () => void;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const [openError, setOpenError] = useState<string | null>(null);
  useEffect(() => closeRef.current?.focus(), []);

  return (
    <>
      <div className="scrim" onClick={onClose} aria-hidden />
      <aside className="drawer" role="dialog" aria-modal="true" aria-labelledby="history-heading">
        <div className="drawer__head">
          <h2 id="history-heading" className="pane__title">
            Analysis history
          </h2>
          <button ref={closeRef} type="button" className="icon-btn" aria-label="Close history" title="Close (Esc)" onClick={onClose}>
            <X size={16} aria-hidden />
          </button>
        </div>
        <div className="drawer__body">
          {openError && <div className="inline-note inline-note--error" role="alert">{openError}</div>}
          {error ? (
            <div className="inline-note inline-note--error" role="alert">
              {error}{" "}
              <button type="button" className="link" onClick={onRetry}>
                Retry
              </button>
            </div>
          ) : items === null ? (
            <div className="viewer__loading">
              <Spinner /> Loading history…
            </div>
          ) : items.length === 0 ? (
            <EmptyState icon={<Clock size={20} />} title="No analyses yet">
              Runs are saved automatically and listed here.
            </EmptyState>
          ) : (
            <ul className="history">
              {items.map((a) => (
                <li key={a.id}>
                  <button
                    type="button"
                    className={`history__item${a.id === currentId ? " is-current" : ""}`}
                    onClick={async () => {
                      setOpenError(null);
                      const err = await onOpen(a.id);
                      if (err) setOpenError(err);
                    }}
                    aria-current={a.id === currentId || undefined}
                  >
                    <span className="history__instruction">{a.instruction}</span>
                    <span className="history__meta">
                      <span className="num">{formatDateTime(a.createdAt)}</span>
                      <span>{plural(a.documentCount, "doc")}</span>
                      <span>{plural(a.findingCount, "finding")}</span>
                      <span>{a.provider === "openai" ? "OpenAI" : "Mock"}</span>
                      {loadingId === a.id && <Spinner size={11} />}
                      {a.id === currentId && <span className="history__current">Open</span>}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </aside>
    </>
  );
}
