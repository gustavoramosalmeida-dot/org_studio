import type { LoadOrgFromSnapshotResult } from "../domain/pipeline/loadOrgFromSnapshot.js";
import type { OrgPerson } from "../domain/org/types.js";
import type { Lanes } from "../org/levels/groupByLanes.js";

export type TeamTransferMeta = {
  wasTransferred: true;
  memberId: string;
  memberName: string;
  fromLeaderId: string;
  fromLeaderName: string;
  toLeaderId: string;
  toLeaderName: string;
  movedAt: string;
  moveSource: "manual-board-transfer";
  originalLeaderId: string;
  originalLeaderName?: string;
  transferSequence: number;
  sortKeyAfterMove: string;
};

export type BoardTeamTransferMap = Record<string, TeamTransferMeta>;

export type PromoteToCoordinatorMeta = {
  wasPromotedToCoordinator: true;
  memberId: string;
  memberName: string;
  fromLeaderId: string;
  fromLeaderName: string;
  promotedAt: string;
  moveSource: "manual-board-promote-to-coordinator";
  originalRole: "member";
  newRole: "coordinator";
};

export type BoardCoordinatorPromoteMap = Record<string, PromoteToCoordinatorMeta>;

export type BoardTimeManualState = {
  transfers: BoardTeamTransferMap;
  promotedToCoordinator: BoardCoordinatorPromoteMap;
};

export const emptyBoardTimeManual = (): BoardTimeManualState => ({
  transfers: {},
  promotedToCoordinator: {},
});

function sortByName(a: string, b: string, byId: Map<string, OrgPerson>): number {
  const an = byId.get(a)?.displayName ?? a;
  const bn = byId.get(b)?.displayName ?? b;
  return an.localeCompare(bn, "pt-BR");
}

export function findBaseTimeLeaderForMember(lanes: Lanes, memberId: string): string | null {
  for (const [leaderId, members] of lanes.timeByLeader) {
    if (members.includes(memberId)) return leaderId;
  }
  return null;
}

export function getEffectiveTimeLeaderForMember(
  timeByLeader: Map<string, string[]>,
  memberId: string
): string | null {
  for (const [leaderId, members] of timeByLeader) {
    if (members.includes(memberId)) return leaderId;
  }
  return null;
}

export function isKnownLeaderForTimeLanes(lanes: Lanes, leaderId: string): boolean {
  const candidate = new Set([...lanes.coordenacao, ...lanes.gestao, ...lanes.top]);
  return candidate.has(leaderId);
}

/** Destino de transferência pode ser líder do snapshot ou coordenador criado pelo overlay. */
export function isValidMoveDestination(
  baseLanes: Lanes,
  toLeaderId: string,
  promoted: BoardCoordinatorPromoteMap
): boolean {
  if (promoted[toLeaderId]) return true;
  return isKnownLeaderForTimeLanes(baseLanes, toLeaderId);
}

/**
 * Overlay de transferência entre líderes TIME (snapshot base inalterado).
 */
export function applyTeamTransferOverlay(
  lanes: Lanes,
  orgModel: LoadOrgFromSnapshotResult,
  transfers: BoardTeamTransferMap
): Map<string, string[]> {
  const byId = orgModel.byId;
  const timeByLeader = new Map<string, string[]>();
  for (const [k, v] of lanes.timeByLeader) {
    timeByLeader.set(k, [...v]);
  }

  const transferredMemberIds = new Set(Object.keys(transfers));

  for (const [, list] of timeByLeader) {
    for (let i = list.length - 1; i >= 0; i--) {
      if (transferredMemberIds.has(list[i]!)) {
        list.splice(i, 1);
      }
    }
  }

  for (const [memberId, meta] of Object.entries(transfers)) {
    const target = meta.toLeaderId;
    const list = timeByLeader.get(target) ?? [];
    if (!list.includes(memberId)) list.push(memberId);
    timeByLeader.set(target, list);
  }

  for (const [k, list] of timeByLeader) {
    const sorted = [...list].sort((a, b) => sortByName(a, b, byId));
    timeByLeader.set(k, sorted);
  }

  return timeByLeader;
}

function stripPromotedFromTime(
  timeByLeader: Map<string, string[]>,
  promoted: BoardCoordinatorPromoteMap
): void {
  const pids = new Set(Object.keys(promoted));
  if (pids.size === 0) return;
  for (const [k, list] of timeByLeader) {
    timeByLeader.set(
      k,
      list.filter((id) => !pids.has(id))
    );
  }
}

/**
 * Composição final do board: snapshot + transferências + coordenadores manuais.
 */
export function composeBoardTimeManualView(
  baseLanes: Lanes,
  orgModel: LoadOrgFromSnapshotResult,
  state: BoardTimeManualState
): {
  coordenacaoDisplay: string[];
  gestao: string[];
  top: string[];
  timeByLeader: Map<string, string[]>;
  leaderOrder: string[];
  /** Líderes válidos como destino de “Movimentar para” (exclui só quem não é líder do recorte). */
  moveDestinationLeaderIds: string[];
} {
  const byId = orgModel.byId;
  const promoted = state.promotedToCoordinator;

  let timeByLeader = applyTeamTransferOverlay(baseLanes, orgModel, state.transfers);
  stripPromotedFromTime(timeByLeader, promoted);

  for (const pid of Object.keys(promoted)) {
    if (!timeByLeader.has(pid)) {
      timeByLeader.set(pid, []);
    }
  }

  const coordSet = new Set(baseLanes.coordenacao);
  for (const id of Object.keys(promoted)) {
    coordSet.add(id);
  }
  const coordenacaoDisplay = [...coordSet].sort((a, b) => sortByName(a, b, byId));

  const candidateLeaders = [...coordenacaoDisplay, ...baseLanes.gestao, ...baseLanes.top];

  const leaderOrder = candidateLeaders.filter((l) => {
    const n = timeByLeader.get(l)?.length ?? 0;
    if (promoted[l]) return true;
    return n > 0;
  });

  const moveDestinationLeaderIds = [...new Set(candidateLeaders)];

  return {
    coordenacaoDisplay,
    gestao: baseLanes.gestao,
    top: baseLanes.top,
    timeByLeader,
    leaderOrder,
    moveDestinationLeaderIds,
  };
}

export type BuildTeamTransferMetaResult =
  | { ok: true; meta: TeamTransferMeta }
  | { ok: false; reason: "same-leader" }
  | { ok: false; reason: "invalid"; message: string };

export function buildTeamTransferMeta(input: {
  memberId: string;
  toLeaderId: string;
  orgModel: LoadOrgFromSnapshotResult;
  baseLanes: Lanes;
  previousByMember: BoardTeamTransferMap | null;
  promotedToCoordinator: BoardCoordinatorPromoteMap;
}): BuildTeamTransferMetaResult {
  const { memberId, toLeaderId, orgModel, baseLanes, previousByMember, promotedToCoordinator } =
    input;
  const byId = orgModel.byId;

  if (promotedToCoordinator[memberId]) {
    return { ok: false, reason: "invalid", message: "Pessoa já está como coordenador (overlay)." };
  }
  if (!byId.has(memberId)) return { ok: false, reason: "invalid", message: "Membro desconhecido." };
  if (!byId.has(toLeaderId))
    return { ok: false, reason: "invalid", message: "Coordenador/líder desconhecido." };
  if (!isValidMoveDestination(baseLanes, toLeaderId, promotedToCoordinator)) {
    return {
      ok: false,
      reason: "invalid",
      message: "Destino não é um líder válido do board TIME.",
    };
  }

  const effectiveMap = applyTeamTransferOverlay(baseLanes, orgModel, previousByMember ?? {});
  stripPromotedFromTime(
    effectiveMap,
    promotedToCoordinator
  );
  const fromLeaderId = getEffectiveTimeLeaderForMember(effectiveMap, memberId);
  if (fromLeaderId == null) {
    return {
      ok: false,
      reason: "invalid",
      message: "Este integrante não está em nenhum time TIME no recorte atual.",
    };
  }
  if (fromLeaderId === toLeaderId) {
    return { ok: false, reason: "same-leader" };
  }

  const memberName = byId.get(memberId)?.displayName ?? memberId;
  const fromLeaderName = byId.get(fromLeaderId)?.displayName ?? fromLeaderId;
  const toLeaderName = byId.get(toLeaderId)?.displayName ?? toLeaderId;

  const prev = previousByMember?.[memberId];
  const baseLeader = findBaseTimeLeaderForMember(baseLanes, memberId);
  const originalLeaderId = prev?.originalLeaderId ?? baseLeader ?? fromLeaderId;
  const originalLeaderName =
    prev?.originalLeaderName ?? (baseLeader != null ? byId.get(baseLeader)?.displayName : undefined);

  const transferSequence = (prev?.transferSequence ?? 0) + 1;
  const movedAt = new Date().toISOString();

  return {
    ok: true,
    meta: {
      wasTransferred: true,
      memberId,
      memberName,
      fromLeaderId,
      fromLeaderName,
      toLeaderId,
      toLeaderName,
      movedAt,
      moveSource: "manual-board-transfer",
      originalLeaderId,
      originalLeaderName,
      transferSequence,
      sortKeyAfterMove: memberName,
    },
  };
}

export function buildPromoteToCoordinatorMeta(input: {
  memberId: string;
  orgModel: LoadOrgFromSnapshotResult;
  baseLanes: Lanes;
  transfers: BoardTeamTransferMap;
  promotedToCoordinator: BoardCoordinatorPromoteMap;
}):
  | { ok: true; meta: PromoteToCoordinatorMeta }
  | { ok: false; reason: "invalid"; message: string } {
  const { memberId, orgModel, baseLanes, transfers, promotedToCoordinator } = input;
  const byId = orgModel.byId;

  if (promotedToCoordinator[memberId]) {
    return { ok: false, reason: "invalid", message: "Já promovido a coordenador (overlay)." };
  }
  if (!byId.has(memberId)) return { ok: false, reason: "invalid", message: "Pessoa desconhecida." };

  const effectiveMap = applyTeamTransferOverlay(baseLanes, orgModel, transfers);
  stripPromotedFromTime(effectiveMap, promotedToCoordinator);
  const fromLeaderId = getEffectiveTimeLeaderForMember(effectiveMap, memberId);
  if (fromLeaderId == null) {
    return {
      ok: false,
      reason: "invalid",
      message: "Só é possível promover integrantes listados no TIME.",
    };
  }

  const memberName = byId.get(memberId)?.displayName ?? memberId;
  const fromLeaderName = byId.get(fromLeaderId)?.displayName ?? fromLeaderId;

  return {
    ok: true,
    meta: {
      wasPromotedToCoordinator: true,
      memberId,
      memberName,
      fromLeaderId,
      fromLeaderName,
      promotedAt: new Date().toISOString(),
      moveSource: "manual-board-promote-to-coordinator",
      originalRole: "member",
      newRole: "coordinator",
    },
  };
}

export function pruneBoardTimeManual(
  state: BoardTimeManualState,
  orgModel: LoadOrgFromSnapshotResult,
  baseLanes: Lanes
): BoardTimeManualState {
  const transfers: BoardTeamTransferMap = {};
  for (const [mid, meta] of Object.entries(state.transfers)) {
    if (!orgModel.byId.has(mid) || !orgModel.byId.has(meta.toLeaderId)) continue;
    if (!isValidMoveDestination(baseLanes, meta.toLeaderId, state.promotedToCoordinator)) continue;
    if (state.promotedToCoordinator[mid]) continue;
    transfers[mid] = meta;
  }

  const promotedToCoordinator: BoardCoordinatorPromoteMap = {};
  for (const [pid, meta] of Object.entries(state.promotedToCoordinator)) {
    if (!orgModel.byId.has(pid)) continue;
    promotedToCoordinator[pid] = meta;
  }

  return { transfers, promotedToCoordinator };
}

/** Id sintético para hit-test do card master TIME (container inteiro da coluna). */
export const ORG_TIME_LEADER_DROP_PREFIX = "__org_time_leader:";

export function timeLeaderDropId(leaderId: string): string {
  return `${ORG_TIME_LEADER_DROP_PREFIX}${leaderId}`;
}

export function parseTimeLeaderDropId(id: string): string | null {
  if (!id.startsWith(ORG_TIME_LEADER_DROP_PREFIX)) return null;
  const rest = id.slice(ORG_TIME_LEADER_DROP_PREFIX.length);
  return rest.length > 0 ? rest : null;
}
