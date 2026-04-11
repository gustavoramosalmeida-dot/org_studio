import type { LoadOrgFromSnapshotResult } from "./pipeline/loadOrgFromSnapshot.js";
import type { OrgPerson } from "./org/types.js";
import { groupByLanes } from "../org/levels/groupByLanes.js";

/**
 * Mesma composição de faixas que `buildPptV2PagePlans` / `OrgPptExportRenderer` (variant coordinator):
 * `groupByLanes` com `presentationMode: true`, membros = `timeByLeader.get(leaderId)`.
 */
export function lanesForCoordinatorPresentation(
  orgModel: LoadOrgFromSnapshotResult
) {
  return groupByLanes({
    roots: orgModel.roots,
    childrenById: orgModel.childrenById,
    byId: orgModel.byId,
    collapsedIds: new Set(),
    visibleIds: null,
    presentationMode: true,
  });
}

export type CoordinatorTeamViewModel =
  | {
      kind: "ready";
      /** Igual ao título do slide PPT: `Time — ${displayName}`. */
      pageTitle: string;
      leaderId: string;
      leader: OrgPerson | undefined;
      /** Membros diretos (leafs), mesma ordem que o PPT (`sortByName`). */
      memberIds: string[];
    }
  | { kind: "not_found" };

/**
 * Resolve a visão de time de um coordenador para UI/PPT.
 * Só considera ids presentes em `lanes.coordenacao` (mesmo conjunto dos slides por coordenador).
 */
export function resolveCoordinatorTeamView(
  orgModel: LoadOrgFromSnapshotResult,
  leaderId: string
): CoordinatorTeamViewModel {
  if (!orgModel.byId.has(leaderId)) {
    return { kind: "not_found" };
  }

  const lanes = lanesForCoordinatorPresentation(orgModel);
  if (!lanes.coordenacao.includes(leaderId)) {
    return { kind: "not_found" };
  }

  const p = orgModel.byId.get(leaderId);
  const name = p?.displayName ?? leaderId;
  const memberIds = lanes.timeByLeader.get(leaderId) ?? [];

  return {
    kind: "ready",
    pageTitle: `Time — ${name}`,
    leaderId,
    leader: p,
    memberIds,
  };
}
