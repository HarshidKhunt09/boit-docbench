import { RefreshCw } from "lucide-react";
import type { HealthState } from "../state/useWorkbench";

/** The product mark: an ink rounded square with a white document glyph. */
export function LogoMark({ size = 24 }: { size?: number }) {
  return (
    <svg className="brand__mark" width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <rect width="32" height="32" rx="8" fill="currentColor" />
      <path
        d="M11 8.5h7l4 4V22a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 10 22V10a1.5 1.5 0 0 1 1-1.5Z"
        fill="none"
        stroke="#fff"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path d="M13.5 15h5M13.5 18.5h5" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function TopBar({ health, onRetryHealth }: { health: HealthState; onRetryHealth: () => void }) {
  return (
    <header className="topbar">
      <div className="brand">
        <LogoMark />
        <span className="brand__name">DocBench</span>
        <span className="brand__slash" aria-hidden />
        <span className="brand__crumb">Case review</span>
      </div>
      {health.status === "error" && (
        <button type="button" className="status-note" onClick={onRetryHealth} title={health.message}>
          <span className="dot dot--red" aria-hidden />
          Can't reach the server
          <span className="status-note__retry">
            <RefreshCw size={14} strokeWidth={1.75} aria-hidden /> Retry
          </span>
        </button>
      )}
    </header>
  );
}
