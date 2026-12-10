import { useEffect, useRef, useState } from "react";
import { ChevronDown, Copy, FileJson } from "lucide-react";
import type { AnalysisResult } from "@docbench/shared";
import { analysisToJson, analysisToMarkdown } from "../../lib/markdown";
import { copyText } from "../../lib/clipboard";
import { useToast } from "../ui/Toast";

/** Split button: main action copies Markdown, the caret offers JSON. */
export function CopyMenu({ result }: { result: AnalysisResult }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const notify = useToast();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const copy = async (kind: "md" | "json") => {
    setOpen(false);
    const ok = await copyText(kind === "md" ? analysisToMarkdown(result) : analysisToJson(result));
    if (ok) notify(kind === "md" ? "Copied as Markdown" : "Copied as JSON");
    else notify("Couldn't access the clipboard", "error");
  };

  return (
    <div className="split" ref={root}>
      <button type="button" className="btn btn--secondary btn--sm split__main" onClick={() => void copy("md")}>
        <Copy size={14} aria-hidden /> Copy Markdown
      </button>
      <button
        type="button"
        className="btn btn--secondary btn--sm split__caret"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="More copy formats"
        onClick={() => setOpen((o) => !o)}
      >
        <ChevronDown size={14} aria-hidden />
      </button>
      {open && (
        <div className="menu__list" role="menu">
          <button type="button" role="menuitem" autoFocus onClick={() => void copy("json")}>
            <FileJson size={14} aria-hidden />
            <span>
              Copy as JSON<small>Full structured result</small>
            </span>
          </button>
        </div>
      )}
    </div>
  );
}
