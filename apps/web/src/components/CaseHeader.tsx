import { Upload } from "lucide-react";
import type { WorkbenchState } from "../state/useWorkbench";
import { formatRelative, plural } from "../lib/format";

/** Page title row. "Upload documents" reuses the sidebar's file input. */
export function CaseHeader({ state }: { state: WorkbenchState }) {
  const docs = state.documents.length;
  return (
    <header className="page-head">
      <div className="page-head__text">
        <h1 className="page-title">Case review</h1>
        <p className="page-sub">
          <span>{plural(docs, "document")}</span>
          <span>{state.selected.length} selected for analysis</span>
          <span>{state.result ? `Last run ${formatRelative(state.result.createdAt)}` : "Not analysed yet"}</span>
        </p>
      </div>
      <label htmlFor="file-input" className="btn btn--primary" role="button" tabIndex={0}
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
