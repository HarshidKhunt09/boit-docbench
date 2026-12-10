import { History } from "lucide-react";
import type { HealthState } from "../state/useWorkbench";
import { providerLabel } from "../lib/format";
import { Button } from "./ui/Button";
import { Dot } from "./ui/Tag";

function ProviderPill({ health, onRetry }: { health: HealthState; onRetry: () => void }) {
  if (health.status === "loading") {
    return (
      <span className="pill">
        <Dot tone="slate" /> Connecting…
      </span>
    );
  }
  if (health.status === "error") {
    return (
      <button type="button" className="pill pill--button" onClick={onRetry} title={health.message}>
        <Dot tone="red" /> API unreachable · Retry
      </button>
    );
  }
  const { provider, model } = health.data;
  return (
    <span
      className="pill"
      title={provider === "openai" ? `Analysis runs on OpenAI (${model})` : "No OPENAI_API_KEY set: a deterministic rule-based analyst is used"}
    >
      <Dot tone={provider === "openai" ? "green" : "slate"} /> <span className="pill__text">{providerLabel(provider, model)}</span>
    </span>
  );
}

export function TopBar({
  health,
  onRetryHealth,
  onOpenHistory,
}: {
  health: HealthState;
  onRetryHealth: () => void;
  onOpenHistory: () => void;
}) {
  return (
    <header className="topbar">
      <div className="brand">
        <svg className="brand__mark" viewBox="0 0 32 32" aria-hidden>
          <rect width="32" height="32" rx="7" fill="#0F5E5A" />
          <rect x="8" y="7" width="12" height="15" rx="2" fill="none" stroke="#F6F4EF" strokeWidth="2" />
          <rect x="12" y="11" width="12" height="15" rx="2" fill="#0F5E5A" stroke="#F6F4EF" strokeWidth="2" />
        </svg>
        <span className="brand__name">DocBench</span>
        <span className="brand__sub">Multi-document workbench</span>
      </div>
      <div className="topbar__actions">
        <ProviderPill health={health} onRetry={onRetryHealth} />
        <Button variant="ghost" icon={<History size={15} aria-hidden />} onClick={onOpenHistory} aria-label="History">
          <span className="topbar__history-label">History</span>
        </Button>
      </div>
    </header>
  );
}
