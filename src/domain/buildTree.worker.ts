/**
 * Worker: validateDataset + buildTree para não bloquear a main thread no drop.
 * Recebe dataset (objeto plano) + requestId, devolve resultado serializado (Maps como entries).
 */

import { validateDataset } from "./org/validateDataset.js";
import { buildTree } from "./org/buildTree.js";

export type BuildTreeWorkerRequest = { dataset: unknown; requestId: number };
export type BuildTreeWorkerResponse = {
  requestId: number;
  dataset: unknown;
  roots: string[];
  childrenByIdEntries: [string, string[]][];
  byIdEntries: [string, unknown][];
  forest: unknown[];
  warnings: unknown[];
} | { requestId: number; error: string };

self.onmessage = (e: MessageEvent<BuildTreeWorkerRequest>) => {
  const { dataset, requestId } = e.data;
  try {
    const v = validateDataset(dataset);
    const t = buildTree(v.dataset, v.byId);
    self.postMessage({
      requestId,
      dataset: v.dataset,
      roots: t.roots,
      childrenByIdEntries: Array.from(t.childrenById.entries()),
      byIdEntries: Array.from(t.byId.entries()),
      forest: t.forest,
      warnings: [...v.warnings, ...t.warnings],
    });
  } catch (err) {
    self.postMessage({
      requestId,
      error: err instanceof Error ? err.message : String(err),
    });
  }
};
