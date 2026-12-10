import type { HealthState } from "../state/useWorkbench";

export function TopBar({ health, onRetryHealth }: { health: HealthState; onRetryHealth: () => void }) {
  return (
    <header className="topbar">
      <div className="brand">
        <svg className="brand__mark" viewBox="0 0 24 24" aria-hidden>
          <rect x="3" y="2.5" width="12" height="15" rx="2.5" fill="none" stroke="#0E7C74" strokeWidth="1.8" />
          <rect x="9" y="6.5" width="12" height="15" rx="2.5" fill="#0E7C74" />
          <path d="M12 11.5h6M12 14.5h6M12 17.5h3.5" stroke="#fff" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
        <span className="brand__name">DocBench</span>
        <span className="brand__slash" aria-hidden>
          /
        </span>
        <span className="brand__crumb">Case review</span>
      </div>
      {health.status === "error" && (
        <button type="button" className="status-note" onClick={onRetryHealth} title={health.message}>
          <span className="dot dot--red" aria-hidden /> Can't reach the server · Retry
        </button>
      )}
    </header>
  );
}
