import { FolderOpen } from "lucide-react";
import { LIMITS } from "@docbench/shared";
import type { WorkbenchActions, WorkbenchState } from "../../state/useWorkbench";
import { UploadDropzone } from "./UploadDropzone";
import { DocumentRow } from "./DocumentRow";
import { UploadRow } from "./UploadRow";
import { RejectedRow } from "./RejectedRow";
import { Spinner } from "../ui/Spinner";

export function DocumentsPanel({ state, actions }: { state: WorkbenchState; actions: WorkbenchActions }) {
  const { documents, selected, uploads, rejected, health } = state;
  const limits = health.status === "ok" ? health.data.limits : null;
  const limitsText = `PDF, TXT, MD, CSV, PNG, JPG · up to ${limits?.maxFiles ?? 10} files, ${limits?.maxFileMb ?? 10} MB each`;
  const allSelected = documents.length > 0 && selected.length === documents.length;
  const someSelected = selected.length > 0 && !allSelected;
  const isEmpty = documents.length === 0 && uploads.length === 0;
  const status = uploads.length
    ? `Uploading ${uploads.length} file${uploads.length === 1 ? "" : "s"}`
    : `${documents.length} ready, ${selected.length} selected`;

  return (
    <section className="pane pane--docs" aria-labelledby="docs-heading">
      <div className="pane__head">
        <h2 id="docs-heading" className="pane__title">
          Case documents
          {documents.length > 0 && <span className="pane__count">{documents.length}</span>}
        </h2>
      </div>
      <div className="pane__body">
        <UploadDropzone onFiles={(f) => void actions.uploadFiles(f)} limitsText={limitsText} compact={!isEmpty} />
        <p className="visually-hidden" aria-live="polite">
          {status}
        </p>

        {!state.documentsLoaded && (
          <div className="docs-loading">
            <Spinner /> Loading documents…
          </div>
        )}
        {state.documentsError && (
          <div className="inline-note inline-note--error" role="alert">
            {state.documentsError}{" "}
            <button type="button" className="link" onClick={() => void actions.loadDocuments()}>
              Retry
            </button>
          </div>
        )}

        {state.documentsLoaded && isEmpty && !state.documentsError && (
          <div className="docs-empty">
            <FolderOpen size={18} aria-hidden />
            <p>
              No documents yet. Try the synthetic loan case in <code>test-files/valid</code>.
            </p>
          </div>
        )}

        {(documents.length > 0 || uploads.length > 0) && (
          <>
            {documents.length > 0 && (
              <div className="docs-toolbar">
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
                  Select all
                </label>
                <span className={`docs-toolbar__count${selected.length > LIMITS.maxDocumentsPerAnalysis ? " is-over" : ""}`}>
                  {selected.length} of {documents.length} selected
                </span>
              </div>
            )}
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
          </>
        )}

        {rejected.length > 0 && (
          <section className="rejected" aria-labelledby="rejected-heading">
            <div className="rejected__head">
              <h3 id="rejected-heading">Couldn't use these files · {rejected.length}</h3>
              {rejected.length > 1 && (
                <button type="button" className="link link--muted" onClick={() => actions.dismissRejected("all")}>
                  Dismiss all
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
      </div>
    </section>
  );
}
