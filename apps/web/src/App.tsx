import { useEffect, useRef } from "react";
import { Upload } from "lucide-react";
import { useWorkbench, type WorkbenchState } from "./state/useWorkbench";
import { useRoute } from "./hooks/useRoute";
import { AppNav } from "./components/Shell/AppNav";
import { PageHeader } from "./components/Shell/PageHeader";
import { DocumentsCard, FILE_INPUT_ID } from "./components/DocumentsPanel/DocumentsCard";
import { InstructionPanel } from "./components/InstructionPanel/InstructionPanel";
import { HistoryPage } from "./components/History/HistoryPage";
import { ResultsView } from "./components/Results/ResultsView";
import { ResultsSkeleton } from "./components/Results/ResultsSkeleton";
import { Onboarding } from "./components/Results/Onboarding";
import { SourceViewer } from "./components/SourceViewer";
import { ToastProvider, useToast } from "./components/ui/Toast";
import { formatRelative, plural } from "./lib/format";

/** Most recent run: the open result, or the newest entry in the history list. */
function lastAnalysedAt(state: WorkbenchState): string | null {
  const times = [state.result?.createdAt, ...(state.history ?? []).map((h) => h.createdAt)].filter(
    (t): t is string => !!t && !Number.isNaN(Date.parse(t)),
  );
  if (times.length === 0) return null;
  return times.reduce((a, b) => (Date.parse(a) >= Date.parse(b) ? a : b));
}

function Workbench() {
  const { state, actions } = useWorkbench();
  const [route, navigate] = useRoute();
  const notify = useToast();
  const running = state.run.status === "running";
  const resultsRef = useRef<HTMLDivElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  /** Set when a history row is opened, so the Case review page scrolls to the results once it renders them. */
  const revealResults = useRef(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && state.viewerOpen) actions.setViewerOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [state.viewerOpen, actions]);

  // Each page starts at the top.
  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
    window.scrollTo({ top: 0 });
  }, [route]);

  useEffect(() => {
    if (route === "case" && revealResults.current && state.result) {
      revealResults.current = false;
      resultsRef.current?.scrollIntoView({ block: "start" });
    }
  }, [route, state.result]);

  const openAnalysis = (id: string) => {
    void actions.openAnalysis(id).then((error) => {
      if (error) {
        notify(`Couldn't open that analysis. ${error}`, "error");
        return;
      }
      revealResults.current = true;
      navigate("case");
    });
  };

  const last = lastAnalysedAt(state);

  return (
    <div className="app">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <AppNav
        route={route}
        onNavigate={navigate}
        historyCount={state.history?.length ?? null}
        health={state.health}
        onRetryHealth={() => void actions.refreshHealth()}
      />
      <main id="main" ref={mainRef} className="main" aria-busy={running} tabIndex={-1}>
        {route === "case" ? (
          <div className="page">
            <PageHeader
              title="Case review"
              meta={[plural(state.documents.length, "document"), last ? `Last analysed ${formatRelative(last)}` : "Not analysed yet"]}
              action={
                <button type="button" className="btn btn--primary" onClick={() => document.getElementById(FILE_INPUT_ID)?.click()}>
                  <Upload size={16} strokeWidth={1.75} aria-hidden /> Upload documents
                </button>
              }
            />
            <DocumentsCard state={state} actions={actions} />
            <InstructionPanel state={state} actions={actions} />
            <div ref={resultsRef} className="page__results">
              {running && !state.result && <ResultsSkeleton />}
              {state.result && (
                <ResultsView
                  result={state.result}
                  stale={running}
                  onOpenSource={actions.openSource}
                  onOpenDoc={actions.openDocument}
                  onRerun={actions.rerun}
                />
              )}
              {!state.result && !running && <Onboarding hasDocuments={state.documents.length > 0} />}
            </div>
          </div>
        ) : (
          <HistoryPage
            items={state.history}
            error={state.historyError}
            currentId={state.result?.id ?? null}
            loadingId={state.loadingAnalysisId}
            running={running}
            onOpen={openAnalysis}
            onRetry={() => void actions.loadHistory()}
          />
        )}
      </main>
      {state.viewerOpen && (
        <>
          <div className="scrim" onClick={() => actions.setViewerOpen(false)} aria-hidden />
          <SourceViewer target={state.viewer} onClose={() => actions.setViewerOpen(false)} />
        </>
      )}
    </div>
  );
}

export function App() {
  return (
    <ToastProvider>
      <Workbench />
    </ToastProvider>
  );
}
