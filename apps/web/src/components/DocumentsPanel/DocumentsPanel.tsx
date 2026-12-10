import { LIMITS } from "@docbench/shared";
import type { WorkbenchActions, WorkbenchState } from "../../state/useWorkbench";
import { UploadDropzone } from "./UploadDropzone";
import { DocumentRow } from "./DocumentRow";
import { UploadRow } from "./UploadRow";
import { RejectedRow } from "./RejectedRow";
import { RecentAnalyses } from "../Sidebar/RecentAnalyses";
import { Spinner } from "../ui/Spinner";
import { useToast } from "../ui/Toast";

/** Left sidebar: documents, rejected files and recent analyses. */
export function DocumentsPanel({ state, actions }: { state: WorkbenchState; actions: WorkbenchActions }) {
  const { documents, selected, uploads, rejected, health } = state;
  const notify = useToast();
  const running = state.run.status === "running";
  const openAnalysis = (id: string) => {
    void actions.openAnalysis(id).then((error) => {
      if (error) notify(`Couldn't open that analysis. ${error}`, "error");
    });
  };
  const limits = health.status === "ok" ? health.data.limits : null;
  const limitsText = `PDF, TXT, MD, CSV, PNG, JPG · ${limits?.maxFileMb ?? 10} MB each`;
  const allSelected = documents.length > 0 && selected.length === documents.length;
  const someSelected = selected.length > 0 && !allSelected;
  const status = uploads.length
    ? `Uploading ${uploads.length} file${uploads.length === 1 ? "" : "s"}`
    : `${documents.length} ready, ${selected.length} selected`;

  return (
    <nav className="sidebar" aria-label="Case">
      <section className="side-section" aria-labelledby="docs-heading">
        <div className="side-head">
          <h2 id="docs-heading" className="side-label">
            Documents <span className="side-count num">{documents.length}</span>
          </h2>
          {documents.length > 0 && (
            <label className="select-all">
              <input
                type="checkbox"
                className="checkbox"
                checked={allSelected}
                ref={(el) => {
                  if (el) el.indeterminate = someSelected;
                }}
                onChange={() => actions.selectAll(!allSelected)}
              />
              <span className={selected.length > LIMITS.maxDocumentsPerAnalysis ? "is-over" : ""}>
                {selected.length}/{documents.length} selected
              </span>
            </label>
          )}
        </div>
        <p className="visually-hidden" aria-live="polite">
          {status}
        </p>

        {!state.documentsLoaded && (
          <p className="side-note">
            <Spinner size={12} /> Loading documents…
          </p>
        )}
        {state.documentsError && (
          <div className="inline-note inline-note--error" role="alert">
            {state.documentsError}{" "}
            <button type="button" className="link" onClick={() => void actions.loadDocuments()}>
              Retry
            </button>
          </div>
        )}

        {(documents.length > 0 || uploads.length > 0) && (
          <ul className="doc-list" aria-label="Documents">
            {documents.map((d) => (
              <DocumentRow
                key={d.id}
                doc={d}
                checked={selected.includes(d.id)}
                active={state.viewerOpen && state.viewer?.documentId === d.id}
                onToggle={() => actions.toggleSelect(d.id)}
                onOpen={() => actions.openDocument(d.id)}
                onDelete={() => actions.deleteDocument(d.id)}
              />
            ))}
            {uploads.map((u) => (
              <UploadRow key={u.key} item={u} />
            ))}
          </ul>
        )}
        <UploadDropzone onFiles={(f) => void actions.uploadFiles(f)} limitsText={limitsText} />
      </section>

      {rejected.length > 0 && (
        <section className="side-section" aria-labelledby="rejected-heading">
          <div className="side-head">
            <h2 id="rejected-heading" className="side-label">
              Couldn't use <span className="side-count side-count--red num">{rejected.length}</span>
            </h2>
            {rejected.length > 1 && (
              <button type="button" className="link link--muted" onClick={() => actions.dismissRejected("all")}>
                Clear
              </button>
            )}
          </div>
          <ul className="doc-list" aria-live="polite">
            {rejected.map((r) => (
              <RejectedRow key={r.key} item={r} onDismiss={() => actions.dismissRejected(r.key)} />
            ))}
          </ul>
        </section>
      )}

      <section className="side-section" aria-labelledby="recent-heading">
        <div className="side-head">
          <h2 id="recent-heading" className="side-label">
            Recent analyses
          </h2>
        </div>
        <RecentAnalyses
          items={state.history}
          error={state.historyError}
          currentId={state.result?.id ?? null}
          loadingId={state.loadingAnalysisId}
          disabled={running}
          onOpen={openAnalysis}
        />
      </section>
    </nav>
  );
}
