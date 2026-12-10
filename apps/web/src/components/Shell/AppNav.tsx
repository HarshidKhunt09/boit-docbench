import { FileSearch, History, RefreshCw } from "lucide-react";
import type { HealthState } from "../../state/useWorkbench";
import type { Route } from "../../hooks/useRoute";
import { providerLabel } from "../../lib/format";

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

const ITEMS = [
  { key: "case", label: "Case review", icon: FileSearch },
  { key: "history", label: "History", icon: History },
] as const;

/** Left navigation: brand, the two pages, and the analyst status. On mobile it becomes a top bar. */
export function AppNav({
  route,
  onNavigate,
  historyCount,
  health,
  onRetryHealth,
}: {
  route: Route;
  onNavigate: (r: Route) => void;
  historyCount: number | null;
  health: HealthState;
  onRetryHealth: () => void;
}) {
  return (
    <nav className="nav" aria-label="Main">
      <a
        className="brand"
        href="#/case"
        onClick={(e) => {
          e.preventDefault();
          onNavigate("case");
        }}
      >
        <LogoMark />
        <span className="brand__name">DocBench</span>
      </a>

      <ul className="nav__list">
        {ITEMS.map(({ key, label, icon: Icon }) => (
          <li key={key}>
            <a
              href={`#/${key}`}
              className="nav__item"
              aria-current={route === key ? "page" : undefined}
              onClick={(e) => {
                e.preventDefault();
                onNavigate(key);
              }}
            >
              <Icon size={16} strokeWidth={1.75} aria-hidden />
              <span className="nav__label">{label}</span>
              {key === "history" && historyCount !== null && historyCount > 0 && (
                <span className="nav__count num">{historyCount}</span>
              )}
            </a>
          </li>
        ))}
      </ul>

      <div className="nav__foot">
        {health.status === "ok" && (
          <p className="nav__status">
            <span className={`dot ${health.data.provider === "openai" ? "dot--green" : "dot--neutral"}`} aria-hidden />
            {health.data.provider === "openai" ? "AI analysis on" : providerLabel(health.data.provider)}
          </p>
        )}
        {health.status === "loading" && (
          <p className="nav__status">
            <span className="dot dot--neutral dot--pulse" aria-hidden />
            Connecting
          </p>
        )}
        {health.status === "error" && (
          <button type="button" className="nav__status nav__status--error" onClick={onRetryHealth} title={health.message}>
            <span className="dot dot--red" aria-hidden />
            Can't reach the server
            <RefreshCw size={14} strokeWidth={1.75} aria-label="Retry" />
          </button>
        )}
      </div>
    </nav>
  );
}
