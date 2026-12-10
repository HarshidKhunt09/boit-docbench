import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, FileSearch, SearchX, X } from "lucide-react";
import type { DocumentDetail } from "@docbench/shared";
import * as api from "../api/client";
import type { ViewerTarget } from "../state/useWorkbench";
import { documentShape, formatNumber, plural } from "../lib/format";
import { findQuoteInSegments, splitByRange } from "../lib/highlight";
import { FileTile } from "./ui/FileTile";
import { Spinner } from "./ui/Spinner";
import { EmptyState } from "./ui/EmptyState";
import { UnverifiedTag } from "./ui/Tag";
import { useFocusTrap } from "../hooks/useFocusTrap";
import { documentCache } from "../lib/documentCache";

type Load = { status: "idle" } | { status: "loading" } | { status: "error"; message: string } | { status: "ok"; doc: DocumentDetail };


function useDocument(id: string | null): Load {
  const [load, setLoad] = useState<Load>({ status: "idle" });
  useEffect(() => {
    if (!id) {
      setLoad({ status: "idle" });
      return;
    }
    const hit = documentCache.get(id);
    if (hit) {
      setLoad({ status: "ok", doc: hit });
      return;
    }
    const ctrl = new AbortController();
    setLoad({ status: "loading" });
    api
      .getDocument(id, ctrl.signal)
      .then((doc) => {
        documentCache.set(id, doc);
        setLoad({ status: "ok", doc });
      })
      .catch((err: unknown) => {
        if (ctrl.signal.aborted) return;
        setLoad({ status: "error", message: api.toApiError(err).message });
      });
    return () => ctrl.abort();
  }, [id]);
  return load;
}

export function SourceViewer({
  target,
  onClose,
  asDrawer,
}: {
  target: ViewerTarget | null;
  onClose: () => void;
  asDrawer: boolean;
}) {
  const load = useDocument(target?.documentId ?? null);
  const markRef = useRef<HTMLElement | null>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const rootRef = useRef<HTMLElement>(null);
  // As a modal drawer, keep keyboard focus inside and hand it back on close (Esc is handled by the app).
  useFocusTrap(rootRef, asDrawer);
  const doc = load.status === "ok" ? load.doc : null;

  const match = useMemo(() => {
    if (!doc || !target?.quote) return null;
    return findQuoteInSegments(doc.segments, target.quote, target.locator ?? undefined);
  }, [doc, target?.quote, target?.locator]);

  useEffect(() => {
    if (asDrawer && target) closeRef.current?.focus();
  }, [asDrawer, target]);

  useEffect(() => {
    if (!doc) return;
    if (markRef.current) {
      markRef.current.scrollIntoView({ block: "center", behavior: "smooth" });
    } else {
      bodyRef.current?.scrollTo({ top: 0 });
    }
  }, [doc, match, target?.nonce]);

  const header = (
    <div className="pane__head viewer__head">
      {doc ? (
        <h2 className="viewer__doc" title={doc.originalName}>
          <FileTile format={doc.format} size="sm" />
          <span className="viewer__name">{doc.originalName}</span>
        </h2>
      ) : (
        <h2 className="viewer__doc viewer__doc--empty">Source viewer</h2>
      )}
      <button ref={closeRef} type="button" className="icon-btn" aria-label="Close source viewer" title="Close (Esc)" onClick={onClose}>
        <X size={16} aria-hidden />
      </button>
    </div>
  );

  let body;
  if (!target) {
    body = (
      <EmptyState icon={<FileSearch size={20} />} title="No source open">
        Click a source chip on any finding, or a document name on the left, to read it here with the cited quote highlighted.
      </EmptyState>
    );
  } else if (load.status === "loading" || load.status === "idle") {
    body = (
      <div className="viewer__loading" role="status">
        <Spinner /> Loading document…
      </div>
    );
  } else if (load.status === "error") {
    body = <div className="inline-note inline-note--error" role="alert">{load.message}</div>;
  } else if (doc) {
    const shape = documentShape(doc);
    body = (
      <>
        <div className="viewer__meta">
          <p className="viewer__stats">
            {shape && <span>{shape}</span>}
            <span className="num">{formatNumber(doc.charCount)} chars</span>
            <span>{plural(doc.segments.length, "segment")}</span>
          </p>
          {target.quote && (
            <p className="viewer__cited">
              {match ? "Highlighted quote at" : "Cited at"} <span className={`viewer__loc${match ? " is-hit" : ""}`}>{target.locator}</span>
              {target.verified === false && <UnverifiedTag />}
            </p>
          )}
        </div>
        {target.quote && !match && (
          <div className="viewer__notice" role="note">
            <p className="viewer__notice-title">
              <SearchX size={16} aria-hidden /> Quote not found in this document
            </p>
            <q className="viewer__notice-quote">{target.quote}</q>
            <p className="viewer__notice-body">The exact text could not be located, so nothing is highlighted.</p>
          </div>
        )}
        {doc.warnings.length > 0 && (
          <ul className="viewer__warn">
            {doc.warnings.map((w, i) => (
              <li key={i}>
                <AlertTriangle size={16} aria-hidden /> {w}
              </li>
            ))}
          </ul>
        )}
        <ol className="segments">
          {doc.segments.map((seg, i) => {
            const range = match?.ranges.get(i);
            return (
              <li key={seg.seq} className={`segment${range ? " segment--hit" : ""}`}>
                <span className="segment__loc">{seg.locator}</span>
                <p className="segment__text">
                  {splitByRange(seg.text, range).map((part, j) =>
                    part.highlighted ? (
                      // Scroll to the first segment of the match.
                      <mark key={`${j}-${target.nonce}`} ref={match?.index === i ? markRef : undefined}>
                        {part.text}
                      </mark>
                    ) : (
                      <span key={j}>{part.text}</span>
                    ),
                  )}
                </p>
              </li>
            );
          })}
        </ol>
      </>
    );
  }

  return (
    <aside
      ref={rootRef}
      tabIndex={-1}
      className={`pane pane--viewer${asDrawer ? " is-drawer" : ""}`}
      aria-label="Source viewer"
      role={asDrawer ? "dialog" : undefined}
      aria-modal={asDrawer || undefined}
    >
      {header}
      <div className="pane__body viewer__body" ref={bodyRef}>
        {body}
      </div>
    </aside>
  );
}
