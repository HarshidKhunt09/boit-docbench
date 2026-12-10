import { useEffect, useState } from "react";
import { PanelRightOpen } from "lucide-react";
import { useWorkbench } from "./state/useWorkbench";
import { TopBar } from "./components/TopBar";
import { DocumentsPanel } from "./components/DocumentsPanel/DocumentsPanel";
import { InstructionPanel } from "./components/InstructionPanel/InstructionPanel";
import { ResultsView } from "./components/Results/ResultsView";
import { Onboarding } from "./components/Results/Onboarding";
import { SourceViewer } from "./components/SourceViewer";
import { HistoryDrawer } from "./components/HistoryDrawer";
import { ToastProvider } from "./components/ui/Toast";

function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setMatches(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [query]);
  return matches;
}

export function App() {
  const { state, actions } = useWorkbench();
  const wide = useMediaQuery("(min-width: 1200px)");
  // On wide screens the viewer is a docked pane that starts open; elsewhere it's a slide-over.
  const viewerVisible = wide ? state.viewerOpen || state.viewer === null : state.viewerOpen;
  const [viewerDismissed, setViewerDismissed] = useState(false);
  const docked = wide && viewerVisible && !(viewerDismissed && state.viewer === null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (state.historyOpen) actions.setHistoryOpen(false);
      else if (!wide && state.viewerOpen) actions.setViewerOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [state.historyOpen, state.viewerOpen, wide, actions]);

  const closeViewer = () => {
    actions.setViewerOpen(false);
    if (state.viewer === null) setViewerDismissed(true);
  };

  const running = state.run.status === "running";

  return (
    <ToastProvider>
      <div className={`app${docked ? " app--viewer" : ""}`}>
        <a className="skip-link" href="#main">
          Skip to instruction
        </a>
        <TopBar health={state.health} onRetryHealth={() => void actions.refreshHealth()} onOpenHistory={() => actions.setHistoryOpen(true)} />
        <DocumentsPanel state={state} actions={actions} />
        <main id="main" className="pane pane--center" aria-busy={running}>
          {wide && !docked && (
            <button type="button" className="viewer-toggle btn btn--ghost btn--sm" onClick={() => {
              setViewerDismissed(false);
              actions.setViewerOpen(true);
            }}>
              <PanelRightOpen size={14} aria-hidden /> Source viewer
            </button>
          )}
          <div className="center">
            <InstructionPanel state={state} actions={actions} />
            {state.result ? (
              <ResultsView
                result={state.result}
                stale={running}
                onOpenSource={actions.openSource}
                onOpenDoc={actions.openDocument}
              />
            ) : (
              !running && <Onboarding />
            )}
            {running && !state.result && (
              <div className="card results-skeleton" aria-hidden>
                <span />
                <span />
                <span />
              </div>
            )}
          </div>
        </main>
        {docked && <SourceViewer target={state.viewer} onClose={closeViewer} asDrawer={false} />}
        {!wide && state.viewerOpen && (
          <>
            <div className="scrim" onClick={() => actions.setViewerOpen(false)} aria-hidden />
            <SourceViewer target={state.viewer} onClose={() => actions.setViewerOpen(false)} asDrawer />
          </>
        )}
        {state.historyOpen && (
          <HistoryDrawer
            items={state.history}
            error={state.historyError}
            currentId={state.result?.id ?? null}
            loadingId={state.loadingAnalysisId}
            onOpen={actions.openAnalysis}
            onClose={() => actions.setHistoryOpen(false)}
            onRetry={() => void actions.loadHistory()}
          />
        )}
      </div>
    </ToastProvider>
  );
}
