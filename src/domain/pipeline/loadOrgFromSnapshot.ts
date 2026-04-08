import type { Snapshot } from "../snapshot/schema.js";
import { snapshotToOrgDataset } from "../adapters/snapshotToOrgDataset.js";
import { validateDataset } from "../org/validateDataset.js";
import { buildTree } from "../org/buildTree.js";
import type { OrgDataset, OrgNode, OrgPerson } from "../org/types.js";
import type { OrgWarning } from "../org/warnings.js";

export type LoadOrgFromSnapshotResult = {
  dataset: OrgDataset;
  byId: Map<string, OrgPerson>;
  forest: OrgNode[];
  roots: string[];
  childrenById: Map<string, string[]>;
  warnings: OrgWarning[];
};

/**
 * Pipeline: Snapshot → OrgDataset → validate → buildTree.
 * Warnings de validação e de buildTree são agregados.
 */
export function loadOrgFromSnapshot(snapshot: Snapshot): LoadOrgFromSnapshotResult {
  const dataset = snapshotToOrgDataset(snapshot);
  const v = validateDataset(dataset);
  const t = buildTree(v.dataset, v.byId);
  return {
    dataset: v.dataset,
    byId: v.byId,
    forest: t.forest,
    roots: t.roots,
    childrenById: t.childrenById,
    warnings: [...v.warnings, ...t.warnings],
  };
}
