import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { ChevronDown, Copy, FileJson } from "lucide-react";
import type { AnalysisResult } from "@docbench/shared";
import { analysisToJson, analysisToMarkdown } from "../../lib/markdown";
import { copyText } from "../../lib/clipboard";
import { useToast } from "../ui/Toast";

/** Split button: main action copies Markdown, the caret offers JSON. */
export function CopyMenu({ result }: { result: AnalysisResult }) {
  const [open, setOpen] = useState<false | "first" | "last">(false);
  const root = useRef<HTMLDivElement>(null);
  const caret = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const notify = useToast();

  const items = () => Array.from(list.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);
  const close = (refocus: boolean) => {
    setOpen(false);
    if (refocus) caret.current?.focus();
  };

  // Focus the first (or last) item when the menu opens.
  useEffect(() => {
    if (!open) return;
    const all = items();
    (open === "last" ? all[all.length - 1] : all[0])?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  const copy = async (kind: "md" | "json") => {
    if (open) close(true);
    const ok = await copyText(kind === "md" ? analysisToMarkdown(result) : analysisToJson(result));
    if (ok) notify(kind === "md" ? "Copied as Markdown" : "Copied as JSON");
    else notify("Couldn't access the clipboard", "error");
  };

  const onCaretKey = (e: ReactKeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setOpen(e.key === "ArrowUp" ? "last" : "first");
    }
  };

  const onMenuKey = (e: ReactKeyboardEvent) => {
    const all = items();
    const at = all.indexOf(document.activeElement as HTMLElement);
    const move = (i: number) => {
      e.preventDefault();
      all[(i + all.length) % all.length]?.focus();
    };
    switch (e.key) {
      case "ArrowDown":
        move(at + 1);
        break;
      case "ArrowUp":
        move(at - 1);
        break;
      case "Home":
        move(0);
        break;
      case "End":
        move(all.length - 1);
        break;
      case "Escape":
        // Keep Esc from also closing the source viewer.
        e.preventDefault();
        e.stopPropagation();
        close(true);
        break;
      case "Tab":
        close(false);
        break;
    }
  };

  return (
    <div className="split" ref={root}>
      <button type="button" className="btn btn--secondary btn--sm split__main" onClick={() => void copy("md")} title="Copy as Markdown">
        <Copy size={16} aria-hidden /> Copy
      </button>
      <button
        ref={caret}
        type="button"
        className="btn btn--secondary btn--sm split__caret"
        aria-haspopup="menu"
        aria-expanded={Boolean(open)}
        aria-controls={open ? "copy-menu" : undefined}
        aria-label="More copy formats"
        onClick={() => setOpen((o) => (o ? false : "first"))}
        onKeyDown={onCaretKey}
      >
        <ChevronDown size={16} aria-hidden />
      </button>
      {open && (
        <div ref={list} id="copy-menu" className="menu__list" role="menu" aria-label="Copy formats" onKeyDown={onMenuKey}>
          <button type="button" role="menuitem" tabIndex={-1} onClick={() => void copy("md")}>
            <Copy size={16} aria-hidden />
            <span>
              Copy as Markdown<small>Readable report for notes or email</small>
            </span>
          </button>
          <button type="button" role="menuitem" tabIndex={-1} onClick={() => void copy("json")}>
            <FileJson size={16} aria-hidden />
            <span>
              Copy as JSON<small>Full structured result</small>
            </span>
          </button>
        </div>
      )}
    </div>
  );
}
