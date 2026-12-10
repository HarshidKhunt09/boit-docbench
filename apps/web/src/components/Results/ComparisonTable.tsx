import { useEffect, useRef, useState } from "react";
import type { AnalysisResult, ComparisonStatus, SourceRef } from "@docbench/shared";
import { Table2 } from "lucide-react";
import { STATUS_LABEL } from "../../lib/format";
import { dedupeComparison, formatCellValue } from "../../lib/comparison";
import { displayLocator } from "../../lib/text";
import { Prose } from "../ui/Prose";
import { Dot, Tag, type TagTone } from "../ui/Tag";
import { EmptyState } from "../ui/EmptyState";
import { FileTile } from "../ui/FileTile";
import { SourceChip } from "./SourceChip";

const STATUS_TONE: Record<ComparisonStatus, TagTone> = {
  match: "green",
  mismatch: "red",
  partial: "amber",
  single_source: "neutral",
};
const STATUS_ORDER: Record<ComparisonStatus, number> = { mismatch: 0, partial: 1, match: 2, single_source: 3 };

/** Tracks whether a horizontal scroller has more content to either side, for the fade hints. */
function useScrollEdges(key: unknown) {
  const ref = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ left: false, right: false });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      const max = el.scrollWidth - el.clientWidth;
      setEdges({ left: el.scrollLeft > 1, right: el.scrollLeft < max - 1 });
    };
    update();
    el.addEventListener("scroll", update, { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => {
      el.removeEventListener("scroll", update);
      ro.disconnect();
    };
  }, [key]);
  return { ref, edges };
}

export function ComparisonTable({ result, onOpen }: { result: AnalysisResult; onOpen: (s: SourceRef) => void }) {
  const { ref, edges } = useScrollEdges(result.comparison.length);
  if (result.comparison.length === 0) {
    return (
      <EmptyState icon={<Table2 size={20} />} title="Nothing to compare">
        No field appeared in more than one document for this instruction.
      </EmptyState>
    );
  }
  const merged = dedupeComparison(result.comparison);
  // Only show columns for documents that contribute at least one value.
  const docs = result.documents.filter((d) => merged.some((r) => r.cells.some((c) => c.documentId === d.id && c.value !== null)));
  const rows = merged.sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status]);
  const valuesOf = (row: (typeof rows)[number]) => row.cells.map((c) => c.value);
  const statusTag = (row: (typeof rows)[number]) => (
    <Tag tone={STATUS_TONE[row.status]}>
      <Dot tone={STATUS_TONE[row.status]} />
      {STATUS_LABEL[row.status]}
    </Tag>
  );

  return (
    <>
      <div className={`cmp-frame${edges.left ? " has-left" : ""}${edges.right ? " has-right" : ""}`}>
        <div className="cmp-wrap" ref={ref}>
          <table className="cmp">
            <thead>
              <tr>
                <th scope="col" className="cmp__field">Field</th>
                <th scope="col" className="cmp__status">Status</th>
                {docs.map((d) => (
                  <th key={d.id} scope="col" title={d.name} className="cmp__doc">
                    <span className="cmp__doc-name">
                      <FileTile format={d.format} size="sm" />
                      <span className="cmp__doc-text">{d.name}</span>
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.field}>
                  <th scope="row" className="cmp__field">
                    <span className="cmp__label">{row.label}</span>
                    {row.note && (
                      <span className="cmp__note">
                        <Prose text={row.note} />
                      </span>
                    )}
                  </th>
                  <td className="cmp__status">{statusTag(row)}</td>
                  {docs.map((d) => {
                    const c = row.cells.find((x) => x.documentId === d.id);
                    if (!c || c.value === null) {
                      return (
                        <td key={d.id} className="cmp__cell cmp__cell--empty">
                          <span aria-label="Not stated">—</span>
                        </td>
                      );
                    }
                    return (
                      <td key={d.id} className="cmp__cell">
                        <span className="cmp__value">{formatCellValue(c.value, valuesOf(row))}</span>
                        {c.source && <SourceChip source={c.source} onOpen={onOpen} showName={false} />}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Narrow results card: one card per field instead of a wide table. */}
      <ul className="cmp-cards">
        {rows.map((row) => (
          <li key={row.field} className="cmp-card">
            <div className="cmp-card__head">
              <span className="cmp__label">{row.label}</span>
              {statusTag(row)}
            </div>
            {row.note && (
              <p className="cmp__note">
                <Prose text={row.note} />
              </p>
            )}
            <ul className="cmp-card__values">
              {docs.map((d) => {
                const c = row.cells.find((x) => x.documentId === d.id);
                if (!c || c.value === null) return null;
                return (
                  <li key={d.id}>
                    <span className="cmp-card__doc fname" title={d.name}>
                      {d.name}
                    </span>
                    <span className="cmp-card__value">{formatCellValue(c.value, valuesOf(row))}</span>
                    {c.source && (
                      <button type="button" className="cmp-card__loc" onClick={() => onOpen(c.source!)}>
                        {displayLocator(c.source.locator)}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ul>
    </>
  );
}
