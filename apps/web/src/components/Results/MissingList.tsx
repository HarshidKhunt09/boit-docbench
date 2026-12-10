import type { MissingItem, SourceRef } from "@docbench/shared";
import { ListChecks } from "lucide-react";
import { Dot } from "../ui/Tag";
import { EmptyState } from "../ui/EmptyState";
import { SourceList } from "./SourceChip";

export function MissingList({ items, onOpen }: { items: readonly MissingItem[]; onOpen: (s: SourceRef) => void }) {
  if (items.length === 0) {
    return (
      <EmptyState icon={<ListChecks size={20} />} title="Nothing reported missing">
        Every expected item for this check was found in the selected documents.
      </EmptyState>
    );
  }
  return (
    <ul className="missing">
      {items.map((m, i) => (
        <li key={`${m.item}-${i}`} className="missing__item">
          <span className="missing__dot">
            <Dot tone="amber" />
          </span>
          <div className="missing__body">
            <p className="missing__title">{m.item}</p>
            {m.reason && <p className="missing__reason">{m.reason}</p>}
            {m.expectedIn && <p className="missing__where">Expected in: {m.expectedIn}</p>}
            {m.sources.length > 0 && <SourceList sources={m.sources} onOpen={onOpen} />}
          </div>
        </li>
      ))}
    </ul>
  );
}
