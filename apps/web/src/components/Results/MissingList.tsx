import type { MissingItem, SourceRef } from "@docbench/shared";
import { CircleDashed, ListChecks } from "lucide-react";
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
          <CircleDashed size={15} className="missing__icon" aria-hidden />
          <div className="missing__body">
            <p className="missing__title">
              {m.item}
              {m.expectedIn && <span className="missing__where">Expected in {m.expectedIn}</span>}
            </p>
            <p className="missing__reason">{m.reason}</p>
            <SourceList sources={m.sources} onOpen={onOpen} />
          </div>
        </li>
      ))}
    </ul>
  );
}
