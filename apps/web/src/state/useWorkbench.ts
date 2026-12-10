import { useCallback, useEffect, useMemo, useReducer, useRef } from "react";
import {
  LIMITS,
  type AnalysisListItem,
  type AnalysisResult,
  type CreateAnalysisRequest,
  type DocumentSummary,
  type HealthResponse,
  type RejectedFile,
  type SourceRef,
} from "@docbench/shared";
import * as api from "../api/client";
import { fileExtension } from "../lib/format";
import { documentCache } from "../lib/documentCache";

/* ------------------------------------------------------------------ */
/* State                                                               */
/* ------------------------------------------------------------------ */

export interface UploadItem {
  key: string;
  name: string;
  size: number;
  /** 0..1 of bytes sent. */
  progress: number;
  /** "sending" while bytes go up, "reading" while the server extracts text. */
  phase: "sending" | "reading";
}

export interface RejectedItem extends RejectedFile {
  key: string;
}

export interface ErrorInfo {
  code: string;
  message: string;
}

export type AnalysisRun =
  | { status: "idle" }
  | { status: "running"; startedAt: number; request: CreateAnalysisRequest }
  | { status: "error"; error: ErrorInfo; request: CreateAnalysisRequest }
  | { status: "done" };

export interface ViewerTarget {
  documentId: string;
  quote: string | null;
  locator: string | null;
  verified: boolean | null;
  /** Changes on every open so re-clicking the same chip re-scrolls. */
  nonce: number;
}

export type HealthState =
  | { status: "loading" }
  | { status: "ok"; data: HealthResponse }
  | { status: "error"; message: string };

export interface WorkbenchState {
  health: HealthState;
  documents: DocumentSummary[];
  documentsLoaded: boolean;
  documentsError: string | null;
  uploads: UploadItem[];
  rejected: RejectedItem[];
  selected: string[];
  instruction: string;
  run: AnalysisRun;
  result: AnalysisResult | null;
  viewer: ViewerTarget | null;
  viewerOpen: boolean;
  history: AnalysisListItem[] | null;
  historyError: string | null;
  loadingAnalysisId: string | null;
}

const initialState: WorkbenchState = {
  health: { status: "loading" },
  documents: [],
  documentsLoaded: false,
  documentsError: null,
  uploads: [],
  rejected: [],
  selected: [],
  instruction: "",
  run: { status: "idle" },
  result: null,
  viewer: null,
  viewerOpen: false,
  history: null,
  historyError: null,
  loadingAnalysisId: null,
};

type Action =
  | { type: "health"; health: HealthState }
  | { type: "documentsLoaded"; documents: DocumentSummary[] }
  | { type: "documentsFailed"; message: string }
  | { type: "uploadStart"; items: UploadItem[] }
  | { type: "uploadProgress"; progress: Record<string, number> }
  | { type: "uploadFinished"; keys: string[]; accepted: DocumentSummary[]; rejected: RejectedItem[] }
  | { type: "reject"; rejected: RejectedItem[] }
  | { type: "dismissRejected"; key: string | "all" }
  | { type: "documentDeleted"; id: string }
  | { type: "toggleSelect"; id: string }
  | { type: "selectAll"; on: boolean }
  | { type: "instruction"; value: string }
  | { type: "runStart"; request: CreateAnalysisRequest; startedAt: number }
  | { type: "runDone"; result: AnalysisResult }
  | { type: "runFailed"; error: ErrorInfo; request: CreateAnalysisRequest }
  | { type: "dismissError" }
  | { type: "openViewer"; target: Omit<ViewerTarget, "nonce"> }
  | { type: "setViewerOpen"; open: boolean }
  | { type: "history"; items: AnalysisListItem[] }
  | { type: "historyFailed"; message: string }
  | { type: "loadingAnalysis"; id: string | null }
  | { type: "analysisLoaded"; result: AnalysisResult };

function reducer(state: WorkbenchState, action: Action): WorkbenchState {
  switch (action.type) {
    case "health":
      return { ...state, health: action.health };
    case "documentsLoaded": {
      // Oldest first, so the list reads in the order the case was assembled.
      const documents = [...action.documents].sort(
        (a, b) => a.createdAt.localeCompare(b.createdAt) || a.originalName.localeCompare(b.originalName),
      );
      const ids = new Set(documents.map((d) => d.id));
      // On a reload keep what the user picked; on first load pre-select the newest documents.
      const reload = state.documentsLoaded && !state.documentsError;
      const selected = reload
        ? state.selected.filter((id) => ids.has(id))
        : documents.slice(-LIMITS.maxDocumentsPerAnalysis).map((d) => d.id);
      return { ...state, documents, documentsLoaded: true, documentsError: null, selected };
    }
    case "documentsFailed":
      return { ...state, documentsLoaded: true, documentsError: action.message };
    case "uploadStart":
      return { ...state, uploads: [...state.uploads, ...action.items] };
    case "uploadProgress":
      return {
        ...state,
        uploads: state.uploads.map((u) => {
          const p = action.progress[u.key];
          if (p === undefined) return u;
          return { ...u, progress: p, phase: p >= 1 ? "reading" : "sending" };
        }),
      };
    case "uploadFinished": {
      const known = new Set(state.documents.map((d) => d.id));
      const fresh = action.accepted.filter((d) => !known.has(d.id));
      const room = LIMITS.maxDocumentsPerAnalysis - state.selected.length;
      return {
        ...state,
        uploads: state.uploads.filter((u) => !action.keys.includes(u.key)),
        documents: [...state.documents, ...fresh],
        rejected: [...action.rejected, ...state.rejected],
        selected: [...state.selected, ...fresh.slice(0, Math.max(0, room)).map((d) => d.id)],
      };
    }
    case "reject":
      return { ...state, rejected: [...action.rejected, ...state.rejected] };
    case "dismissRejected":
      return {
        ...state,
        rejected: action.key === "all" ? [] : state.rejected.filter((r) => r.key !== action.key),
      };
    case "documentDeleted":
      return {
        ...state,
        documents: state.documents.filter((d) => d.id !== action.id),
        selected: state.selected.filter((id) => id !== action.id),
        viewer: state.viewer?.documentId === action.id ? null : state.viewer,
      };
    case "toggleSelect":
      return {
        ...state,
        selected: state.selected.includes(action.id)
          ? state.selected.filter((id) => id !== action.id)
          : [...state.selected, action.id],
      };
    case "selectAll":
      return { ...state, selected: action.on ? state.documents.map((d) => d.id) : [] };
    case "instruction":
      return { ...state, instruction: action.value };
    case "runStart":
      // Starting a run cancels any history item that was still loading.
      return {
        ...state,
        run: { status: "running", startedAt: action.startedAt, request: action.request },
        loadingAnalysisId: null,
      };
    case "runDone":
      return { ...state, run: { status: "done" }, result: action.result };
    case "runFailed":
      return { ...state, run: { status: "error", error: action.error, request: action.request } };
    case "dismissError":
      return { ...state, run: state.result ? { status: "done" } : { status: "idle" } };
    case "openViewer":
      return {
        ...state,
        viewer: { ...action.target, nonce: (state.viewer?.nonce ?? 0) + 1 },
        viewerOpen: true,
      };
    case "setViewerOpen":
      return { ...state, viewerOpen: action.open };
    case "history":
      return { ...state, history: action.items, historyError: null };
    case "historyFailed":
      return { ...state, historyError: action.message };
    case "loadingAnalysis":
      return { ...state, loadingAnalysisId: action.id };
    case "analysisLoaded":
      // A running analysis owns the results area; never let a history load replace it.
      if (state.run.status === "running") return { ...state, loadingAnalysisId: null };
      return {
        ...state,
        result: action.result,
        instruction: action.result.instruction,
        run: { status: "done" },
        loadingAnalysisId: null,
      };
  }
}

/* ------------------------------------------------------------------ */
/* Derived: why the Analyse button is disabled                         */
/* ------------------------------------------------------------------ */

export function analyseBlocker(state: WorkbenchState): string | null {
  if (state.run.status === "running") return "Analysis in progress…";
  if (state.documents.length === 0) return "Add at least one document to analyse.";
  if (state.uploads.length > 0) return "Wait for uploads to finish.";
  if (state.selected.length === 0) return "Select at least one document.";
  if (state.selected.length > LIMITS.maxDocumentsPerAnalysis) {
    return `Select at most ${LIMITS.maxDocumentsPerAnalysis} documents.`;
  }
  const len = state.instruction.trim().length;
  if (len < LIMITS.instructionMin) {
    return len === 0
      ? "Describe what to check, or pick an example."
      : `Instruction needs at least ${LIMITS.instructionMin} characters.`;
  }
  if (len > LIMITS.instructionMax) return `Instruction is over ${LIMITS.instructionMax} characters.`;
  return null;
}

/* ------------------------------------------------------------------ */
/* Hook                                                                */
/* ------------------------------------------------------------------ */

let keySeq = 0;
const nextKey = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${(keySeq++).toString(36)}`;

const FALLBACK_EXTENSIONS = [".pdf", ".txt", ".md", ".markdown", ".csv", ".png", ".jpg", ".jpeg"];

export function useWorkbench() {
  const [state, dispatch] = useReducer(reducer, initialState);
  const stateRef = useRef(state);
  stateRef.current = state;
  /** Latest analysis run; responses from older runs are ignored. */
  const runSeq = useRef(0);
  const running = useRef(false);
  /** In-flight "open past analysis" request; a newer click aborts the older one. */
  const openCtrl = useRef<AbortController | null>(null);
  /** Latest history refresh; older list responses are ignored. */
  const historySeq = useRef(0);

  const cancelOpen = useCallback(() => {
    openCtrl.current?.abort();
    openCtrl.current = null;
  }, []);

  const refreshHistory = useCallback(async (reportError: boolean) => {
    const seq = ++historySeq.current;
    try {
      const items = await api.listAnalyses();
      if (seq === historySeq.current) dispatch({ type: "history", items });
    } catch (err) {
      // The sidebar list is secondary; on a background refresh it keeps its previous content.
      if (reportError && seq === historySeq.current) {
        dispatch({ type: "historyFailed", message: api.toApiError(err).message });
      }
    }
  }, []);

  const refreshHealth = useCallback(async () => {
    try {
      const data = await api.getHealth();
      dispatch({ type: "health", health: { status: "ok", data } });
    } catch (err) {
      dispatch({ type: "health", health: { status: "error", message: api.toApiError(err).message } });
    }
  }, []);

  const loadDocuments = useCallback(async () => {
    try {
      dispatch({ type: "documentsLoaded", documents: await api.listDocuments() });
    } catch (err) {
      dispatch({ type: "documentsFailed", message: api.toApiError(err).message });
    }
  }, []);

  useEffect(() => {
    void refreshHealth();
    void loadDocuments();
    void refreshHistory(true);
  }, [refreshHealth, loadDocuments, refreshHistory]);

  /** Client-side pre-checks mirror the server's cheap checks so one bad file never sinks a batch. */
  const uploadFiles = useCallback(async (input: readonly File[]) => {
    if (input.length === 0) return;
    const health = stateRef.current.health;
    const limits = health.status === "ok" ? health.data.limits : null;
    const maxBytes = (limits?.maxFileMb ?? 10) * 1024 * 1024;
    const maxFiles = limits?.maxFiles ?? 10;
    const allowed = new Set((limits?.acceptedExtensions ?? FALLBACK_EXTENSIONS).map((e) => e.toLowerCase()));

    const early: RejectedItem[] = [];
    const ok: File[] = [];
    for (const file of input) {
      const ext = fileExtension(file.name);
      if (!allowed.has(ext)) {
        early.push({
          key: nextKey("rej"),
          fileName: file.name,
          code: "UNSUPPORTED_TYPE",
          message: `${ext || "Files without an extension"} isn't accepted. Use PDF, TXT, MD, CSV, PNG or JPG.`,
        });
      } else if (file.size === 0) {
        early.push({ key: nextKey("rej"), fileName: file.name, code: "EMPTY_FILE", message: "The file has no content." });
      } else if (file.size > maxBytes) {
        early.push({
          key: nextKey("rej"),
          fileName: file.name,
          code: "FILE_TOO_LARGE",
          message: `${(file.size / 1024 / 1024).toFixed(1)} MB is over the ${limits?.maxFileMb ?? 10} MB limit.`,
        });
      } else {
        ok.push(file);
      }
    }
    if (early.length > 0) dispatch({ type: "reject", rejected: early });

    // Send in batches the server accepts.
    const batches: File[][] = [];
    for (let i = 0; i < ok.length; i += maxFiles) batches.push(ok.slice(i, i + maxFiles));

    await Promise.all(
      batches.map(async (batch) => {
        const items: UploadItem[] = batch.map((f) => ({
          key: nextKey("up"),
          name: f.name,
          size: f.size,
          progress: 0,
          phase: "sending",
        }));
        dispatch({ type: "uploadStart", items });
        const keys = items.map((i) => i.key);
        // Map overall bytes sent onto each file in multipart order.
        const totalFileBytes = batch.reduce((s, f) => s + f.size, 0) || 1;
        try {
          const res = await api.uploadDocuments(batch, (loaded, total) => {
            const sent = (loaded / total) * totalFileBytes;
            let offset = 0;
            const progress: Record<string, number> = {};
            items.forEach((item) => {
              progress[item.key] = Math.min(1, Math.max(0, (sent - offset) / (item.size || 1)));
              offset += item.size;
            });
            dispatch({ type: "uploadProgress", progress });
          });
          dispatch({
            type: "uploadFinished",
            keys,
            accepted: res.accepted,
            rejected: res.rejected.map((r) => ({ ...r, key: nextKey("rej") })),
          });
        } catch (err) {
          const e = api.toApiError(err);
          dispatch({
            type: "uploadFinished",
            keys,
            accepted: [],
            rejected: batch.map((f) => ({
              key: nextKey("rej"),
              fileName: f.name,
              code: e.code === "TOO_MANY_FILES" ? "TOO_MANY_FILES" : "UNREADABLE",
              message: e.message,
            })),
          });
        }
      }),
    );
  }, []);

  const deleteDocument = useCallback(async (id: string): Promise<string | null> => {
    try {
      await api.deleteDocument(id);
      documentCache.forget(id);
      dispatch({ type: "documentDeleted", id });
      return null;
    } catch (err) {
      const e = api.toApiError(err);
      if (e.code === "NOT_FOUND") {
        documentCache.forget(id);
        dispatch({ type: "documentDeleted", id });
        return null;
      }
      return e.message;
    }
  }, []);

  const runAnalysis = useCallback(
    async (request: CreateAnalysisRequest) => {
      // Guard synchronously: state only says "running" after the next render.
      if (running.current) return;
      running.current = true;
      cancelOpen();
      const seq = ++runSeq.current;
      dispatch({ type: "runStart", request, startedAt: Date.now() });
      try {
        const result = await api.createAnalysis(request);
        if (seq !== runSeq.current) return;
        dispatch({ type: "runDone", result });
        void refreshHistory(false);
      } catch (err) {
        if (seq !== runSeq.current) return;
        const e = api.toApiError(err);
        dispatch({ type: "runFailed", error: { code: e.code, message: e.message }, request });
      } finally {
        if (seq === runSeq.current) running.current = false;
      }
    },
    [cancelOpen, refreshHistory],
  );

  const analyse = useCallback(() => {
    const s = stateRef.current;
    if (analyseBlocker(s)) return;
    void runAnalysis({ instruction: s.instruction.trim(), documentIds: [...s.selected] });
  }, [runAnalysis]);

  const retry = useCallback(() => {
    const s = stateRef.current;
    if (s.run.status === "error") void runAnalysis(s.run.request);
  }, [runAnalysis]);

  const rerun = useCallback(() => {
    const s = stateRef.current;
    if (!s.result || s.run.status === "running") return;
    void runAnalysis({ instruction: s.result.instruction, documentIds: s.result.documents.map((d) => d.id) });
  }, [runAnalysis]);

  const loadHistory = useCallback(() => refreshHistory(true), [refreshHistory]);

  /**
   * Open a past analysis. Ignored while a run is in progress (the run owns the
   * results area). A newer click aborts an older one, so the last click wins.
   * Resolves to an error message, or null on success / when superseded.
   */
  const openAnalysis = useCallback(async (id: string): Promise<string | null> => {
    if (running.current) return null;
    openCtrl.current?.abort();
    const ctrl = new AbortController();
    openCtrl.current = ctrl;
    dispatch({ type: "loadingAnalysis", id });
    try {
      const result = await api.getAnalysis(id, ctrl.signal);
      if (openCtrl.current !== ctrl) return null;
      openCtrl.current = null;
      dispatch({ type: "analysisLoaded", result });
      return null;
    } catch (err) {
      if (ctrl.signal.aborted || openCtrl.current !== ctrl) return null;
      openCtrl.current = null;
      dispatch({ type: "loadingAnalysis", id: null });
      return api.toApiError(err).message;
    }
  }, []);

  const actions = useMemo(
    () => ({
      refreshHealth,
      loadDocuments,
      uploadFiles,
      deleteDocument,
      analyse,
      retry,
      rerun,
      loadHistory,
      openAnalysis,
      dismissRejected: (key: string | "all") => dispatch({ type: "dismissRejected", key }),
      toggleSelect: (id: string) => dispatch({ type: "toggleSelect", id }),
      selectAll: (on: boolean) => dispatch({ type: "selectAll", on }),
      setInstruction: (value: string) => dispatch({ type: "instruction", value }),
      dismissError: () => dispatch({ type: "dismissError" }),
      openSource: (source: SourceRef) =>
        dispatch({
          type: "openViewer",
          target: {
            documentId: source.documentId,
            quote: source.quote,
            locator: source.locator,
            verified: source.verified,
          },
        }),
      openDocument: (documentId: string) =>
        dispatch({ type: "openViewer", target: { documentId, quote: null, locator: null, verified: null } }),
      setViewerOpen: (open: boolean) => dispatch({ type: "setViewerOpen", open }),
    }),
    [refreshHealth, loadDocuments, uploadFiles, deleteDocument, analyse, retry, rerun, loadHistory, openAnalysis],
  );

  return { state, actions };
}

export type WorkbenchActions = ReturnType<typeof useWorkbench>["actions"];
