import type { AnalysisResult, ComparisonStatus, SourceRef } from "@docbench/shared";
import { Table2 } from "lucide-react";
import { STATUS_LABEL, truncateMiddle } from "../../lib/format";
import { Dot, Tag, type TagTone } from "../ui/Tag";
import { EmptyState } from "../ui/EmptyState";
import { SourceChip } from "./SourceChip";

const STATUS_TONE: Record<ComparisonStatus, TagTone> = {
  match: "green",
  mismatch: "red",
  partial: "amber",
  single_source: "slate",
};
const STATUS_ORDER: Record<ComparisonStatus, number> = { mismatch: 0, partial: 1, match: 2, single_source: 3 };

export function ComparisonTable({ result, onOpen }: { result: AnalysisResult; onOpen: (s: SourceRef) => void }) {
  if (result.comparison.length === 0) {
    return (
      <EmptyState icon={<Table2 size={20} />} title="Nothing to compare">
        No field appeared in more than one document for this instruction.
      </EmptyState>
    );
  }
  // Only show columns for documents that contribute at least one value.
  const docs = result.documents.filter((d) =>
    result.comparison.some((r) => r.cells.some((c) => c.documentId === d.id && c.value !== null)),
  );
  const rows = [...result.comparison].sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status]);

  return (
    <div className="table-wrap cmp-wrap">
      <table className="cmp">
        <thead>
          <tr>
            <th scope="col" className="cmp__field">Field</th>
            {docs.map((d) => (
              <th key={d.id} scope="col" title={d.name}>
                {truncateMiddle(d.name, 26)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.field} className={`cmp__row--${row.status}`}>
              <th scope="row" className="cmp__field">
                <span className="cmp__label">{row.label}</span>
                <Tag tone={STATUS_TONE[row.status]}>
                  <Dot tone={STATUS_TONE[row.status]} />
                  {STATUS_LABEL[row.status]}
                </Tag>
                {row.note && <span className="cmp__note">{row.note}</span>}
              </th>
              {docs.map((d) => {
                const c = row.cells.find((x) => x.documentId === d.id);
                if (!c || c.value === null) {
                  return (
                    <td key={d.id} className="cmp__empty">
                      <span aria-label="Not stated">—</span>
                    </td>
                  );
                }
                return (
                  <td key={d.id}>
                    <span className="cmp__value">{c.value}</span>
                    {c.source && <SourceChip source={c.source} onOpen={onOpen} showName={false} />}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
