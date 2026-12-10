import { useRef, useState, type DragEvent } from "react";
import { Upload } from "lucide-react";
import { LIMITS } from "@docbench/shared";
import type { WorkbenchActions, WorkbenchState } from "../../state/useWorkbench";
import { plural } from "../../lib/format";
import { DocumentRow } from "./DocumentRow";
import { UploadRow } from "./UploadRow";
import { RejectedNotice } from "./RejectedNotice";
import { Spinner } from "../ui/Spinner";

export const ACCEPT = ".pdf,.txt,.md,.csv,.png,.jpg,.jpeg";
/** The hidden file input; the page header's "Upload documents" button opens it too. */
export const FILE_INPUT_ID = "file-input";

/** Documents of the case: a selectable table, upload progress, refused files, and a drop target over the whole card. */
export function DocumentsCard({ state, actions }: { state: WorkbenchState; actions: WorkbenchActions }) {
  const { documents, selected, uploads, rejected, health } = state;
  const input = useRef<HTMLInputElement>(null);
  const depth = useRef(0);
  const [over, setOver] = useState(false);

  const maxMb = health.status === "ok" ? health.data.limits.maxFileMb : 10;
  const empty = state.documentsLoaded && !state.documentsError && documents.length === 0 && uploads.length === 0;
  const allSelected = documents.length > 0 && selected.length === documents.length;
  const someSelected = selected.length > 0 && !allSelected;
  const overLimit = selected.length > LIMITS.maxDocumentsPerAnalysis;
  const browse = () => input.current?.click();

  const dragProps = {
    onDragEnter: (e: DragEvent) => {
      if (!e.dataTransfer.types.includes("Files")) return;
      e.preventDefault();
      depth.current += 1;
      setOver(true);
    },
    onDragOver: (e: DragEvent) => {
      if (e.dataTransfer.types.includes("Files")) e.preventDefault();
    },
    onDragLeave: () => {
      depth.current = Math.max(0, depth.current - 1);
      if (depth.current === 0) setOver(false);
    },
    onDrop: (e: DragEvent) => {
      e.preventDefault();
      depth.current = 0;
      setOver(false);
      const files = Array.from(e.dataTransfer.files);
      if (files.length) void actions.uploadFiles(files);
    },
  };

  let meta: string;
  if (!state.documentsLoaded) meta = "Loading";
  else if (uploads.length > 0) meta = `Uploading ${plural(uploads.length, "file")}`;
  else if (documents.length === 0) meta = "No files yet";
  else meta = `${selected.length} of ${documents.length} selected`;

  return (
    <section className={`card docs${over ? " is-over" : ""}`} aria-labelledby="docs-heading" {...dragProps}>
      <header className="card-head">
        <h2 id="docs-heading" className="card-title">
          Documents
        </h2>
        <p className={`card-meta num${overLimit ? " is-over" : ""}`} aria-live="polite">
          {meta}
          {overLimit && ` · at most ${LIMITS.maxDocumentsPerAnalysis} per analysis`}
        </p>
      </header>

      {!state.documentsLoaded && (
        <div className="docs__loading">
          <Spinner size={14} /> Loading documents
        </div>
      )}

      {state.documentsError && (
        <div className="docs__body">
          <div className="inline-note inline-note--error" role="alert">
            Couldn't load documents. {state.documentsError}{" "}
            <button type="button" className="link" onClick={() => void actions.loadDocuments()}>
              Retry
            </button>
          </div>
        </div>
      )}

      {empty && (
        <div className="docs__body">
          <div className="dropzone">
            <span className="dropzone__icon" aria-hidden>
              <Upload size={20} strokeWidth={1.75} />
            </span>
            <p className="dropzone__title">Add documents</p>
            <p className="dropzone__hint">
              <span className="nowrap">Drop files here or browse</span> · <span className="nowrap">PDF, TXT, MD, CSV, PNG, JPG</span> ·{" "}
              <span className="nowrap">up to {maxMb} MB each</span>
            </p>
            <button type="button" className="btn btn--secondary btn--sm dropzone__btn" onClick={browse}>
              Browse files
            </button>
          </div>
        </div>
      )}

      {(documents.length > 0 || uploads.length > 0) && (
        <div className="docs__table">
          <table className="table docs-table">
            <thead>
              <tr>
                <th scope="col" className="docs-col-check">
                  <input
                    type="checkbox"
                    className="checkbox"
                    aria-label="Select all documents"
                    disabled={documents.length === 0}
                    checked={allSelected}
                    ref={(el) => {
                      if (el) el.indeterminate = someSelected;
                    }}
                    onChange={() => actions.selectAll(!allSelected)}
                  />
                </th>
                <th scope="col" className="docs-col-name">
                  Name
                </th>
                <th scope="col" className="docs-col-type">
                  Type
                </th>
                <th scope="col" className="docs-col-len">
                  Length
                </th>
                <th scope="col" className="docs-col-size">
                  Size
                </th>
                <th scope="col" className="docs-col-added">
                  Added
                </th>
                <th scope="col" className="docs-col-actions">
                  <span className="visually-hidden">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {uploads.map((u) => (
                <UploadRow key={u.key} item={u} />
              ))}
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
            </tbody>
          </table>
        </div>
      )}

      <RejectedNotice items={rejected} onDismiss={actions.dismissRejected} />

      {over && (
        <div className="docs__drop" aria-hidden>
          <span className="dropzone__icon">
            <Upload size={20} strokeWidth={1.75} />
          </span>
          Drop to upload
        </div>
      )}

      <input
        ref={input}
        id={FILE_INPUT_ID}
        className="visually-hidden"
        type="file"
        multiple
        accept={ACCEPT}
        aria-label="Upload documents"
        tabIndex={-1}
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (files.length) void actions.uploadFiles(files);
        }}
      />
    </section>
  );
}
