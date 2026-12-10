import { useEffect, useState } from "react";
import { useWorkbench } from "./state/useWorkbench";
import { TopBar } from "./components/TopBar";
import { DocumentsPanel } from "./components/DocumentsPanel/DocumentsPanel";
import { InstructionPanel } from "./components/InstructionPanel/InstructionPanel";
import { CaseHeader } from "./components/CaseHeader";
import { ResultsView } from "./components/Results/ResultsView";
import { ResultsSkeleton } from "./components/Results/ResultsSkeleton";
import { Onboarding } from "./components/Results/Onboarding";
import { SourceViewer } from "./components/SourceViewer";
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
  // ≥1200px: the viewer is a docked pane that collapses to a slim rail. Below: a slide-over drawer.
  const wide = useMediaQuery("(min-width: 1200px)");
  const docked = wide && state.viewerOpen;
  const running = state.run.status === "running";

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (state.viewerOpen) actions.setViewerOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [state.viewerOpen, actions]);

  return (
    <ToastProvider>
      <div className={`app${docked ? " app--viewer" : ""}`}>
        <a className="skip-link" href="#main">
          Skip to instruction
        </a>
        <TopBar health={state.health} onRetryHealth={() => void actions.refreshHealth()} />
        <DocumentsPanel state={state} actions={actions} onOpenAnalysis={(id) => void actions.openAnalysis(id)} />
        <main id="main" className="pane pane--center" aria-busy={running}>
          <div className="center">
            <CaseHeader state={state} />
            <InstructionPanel state={state} actions={actions} />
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
        </main>
        {docked && <SourceViewer target={state.viewer} onClose={() => actions.setViewerOpen(false)} asDrawer={false} />}
        {!wide && state.viewerOpen && (
          <>
            <div className="scrim" onClick={() => actions.setViewerOpen(false)} aria-hidden />
            <SourceViewer target={state.viewer} onClose={() => actions.setViewerOpen(false)} asDrawer />
          </>
        )}
      </div>
    </ToastProvider>
  );
}
