import type { DocumentDetail } from "@docbench/shared";

/**
 * Session cache of full document texts for the source viewer. Entries are
 * dropped when a document is deleted so a re-used id never shows stale text.
 */
const cache = new Map<string, DocumentDetail>();

export const documentCache = {
  get: (id: string): DocumentDetail | undefined => cache.get(id),
  set: (id: string, doc: DocumentDetail): void => {
    cache.set(id, doc);
  },
  forget: (id: string): void => {
    cache.delete(id);
  },
};
