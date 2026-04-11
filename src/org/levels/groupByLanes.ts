import type { OrgPerson } from "../../domain/org/types.js";
import { buildRoleKindById } from "../../domain/orgSelectors.js";
import type { RoleKind } from "../../domain/orgSelectors.js";

export type GroupByLanesInput = {
  roots: string[];
  childrenById: Map<string, string[]>;
  byId: Map<string, OrgPerson>;
  collapsedIds?: Set<string>;
  /** Quando fornecido (foco), só incluir ids neste set. */
  visibleIds?: Set<string> | null;
  /** Modo apresentação: GERENTE, GESTÃO condicional, COORDENAÇÃO estendida (ver docstring). */
  presentationMode?: boolean;
};

/** Papel do root primário (primeiro em `top`) para título em modo apresentação. `leaf` = domain `member`. */
export type RootPresentationRole = "manager" | "coordinator" | "leaf";

export type Lanes = {
  top: string[];
  gestao: string[];
  coordenacao: string[];
  /** Primeiro root visível: Gerente / Coordenador / Colaborador na UI de apresentação. */
  rootRoleKind: RootPresentationRole;
  /** key = leaderId (root, gerente ou coordenador), value = ids dos leafs diretos (team members) */
  timeByLeader: Map<string, string[]>;
  /** ordem dos líderes para renderizar colunas TIME (só líderes com pelo menos 1 leaf direto) */
  leaderOrder: string[];
};

function rootPresentationRole(
  roleById: Record<string, RoleKind>,
  primaryRootId: string | undefined
): RootPresentationRole {
  if (!primaryRootId) return "leaf";
  const rk = roleById[primaryRootId];
  if (rk === "manager") return "manager";
  if (rk === "coordinator") return "coordinator";
  return "leaf";
}

export type ShouldShowGestaoTierInput = {
  rootId: string;
  directReportsById: Map<string, string[]>;
};

/**
 * Existe “tier” GESTÃO quando há pelo menos um encadeamento root → d → sub em que d e sub lideram
 * (sub tem ao menos um subordinado).
 */
export function shouldShowGestaoTier(input: ShouldShowGestaoTierInput): boolean {
  const { rootId, directReportsById } = input;
  const directs = directReportsById.get(rootId) ?? [];
  for (const d of directs) {
    if ((directReportsById.get(d)?.length ?? 0) === 0) continue;
    for (const sub of directReportsById.get(d) ?? []) {
      if ((directReportsById.get(sub)?.length ?? 0) > 0) return true;
    }
  }
  return false;
}

function shouldShowGestaoTierForForest(
  roots: string[],
  childrenById: Map<string, string[]>,
  baseVisible: Set<string>
): boolean {
  const visibleMap = new Map<string, string[]>();
  for (const [k, v] of childrenById) {
    visibleMap.set(
      k,
      v.filter((id) => baseVisible.has(id))
    );
  }
  for (const rootId of roots) {
    if (!baseVisible.has(rootId)) continue;
    if (shouldShowGestaoTier({ rootId, directReportsById: visibleMap }))
      return true;
  }
  return false;
}

/** Coordenadores na subárvore de cada gerente (role coordinator), sem incluir os próprios gerentes. */
function collectCoordinatorsUnderManagers(
  managerIds: string[],
  childrenById: Map<string, string[]>,
  baseVisible: Set<string>,
  roleById: Record<string, RoleKind>
): string[] {
  const out = new Set<string>();
  for (const m of managerIds) {
    const stack = [...(childrenById.get(m) ?? []).filter((id) => baseVisible.has(id))];
    while (stack.length) {
      const id = stack.pop()!;
      if (roleById[id] === "member") continue;
      if (roleById[id] === "coordinator") out.add(id);
      for (const c of childrenById.get(id) ?? []) {
        if (baseVisible.has(c)) stack.push(c);
      }
    }
  }
  return [...out];
}

function sortByName(a: string, b: string, byId: Map<string, OrgPerson>): number {
  const an = byId.get(a)?.displayName ?? a;
  const bn = byId.get(b)?.displayName ?? b;
  return an.localeCompare(bn, "pt-BR");
}

function visibleIdsFromTree(
  roots: string[],
  childrenById: Map<string, string[]>,
  collapsedIds: Set<string>
): Set<string> {
  const visible = new Set<string>();
  const q = [...roots];
  while (q.length) {
    const id = q.shift()!;
    if (visible.has(id)) continue;
    visible.add(id);
    if (collapsedIds.has(id)) continue;
    for (const c of childrenById.get(id) ?? []) q.push(c);
  }
  return visible;
}

/**
 * Agrupa por faixas (TOPO/GESTÃO/COORDENAÇÃO) e TIME por líder, usando papéis (role-based):
 * - Líder = tem ao menos 1 subordinado; Coordenador = líder cujos subordinados diretos não têm subordinados;
 *   Gerente = líder com ao menos 1 subordinado que também é líder; Leaf (member) = sem subordinados.
 * - TOPO = roots visíveis.
 * - GESTÃO = filhos diretos do root que são gerentes (manager).
 * - COORDENAÇÃO = filhos diretos do root que são coordenadores (coordinator).
 * - TIME = coluna por líder (root/gerente/coordenador) que tem ao menos 1 leaf direto; lista só os leafs diretos.
 * - Nenhum "Outros": leafs aparecem apenas no TIME do seu líder.
 *
 * **Modo apresentação** (`presentationMode === true`):
 * - Se não existir tier GESTÃO (`shouldShowGestaoTier` falso para a floresta): `gestao` vazio e todos os
 *   líderes diretos do root (ex-gestão + ex-coordenação) em `coordenacao`.
 * - Se existir tier: `gestao` como no modo normal; `coordenacao` inclui diretos coordenadores do root e
 *   coordenadores abaixo dos gerentes (subárvore).
 */
export function groupByLanes(input: GroupByLanesInput): Lanes {
  const {
    roots,
    childrenById,
    byId,
    collapsedIds = new Set<string>(),
    visibleIds = null,
    presentationMode = false,
  } = input;

  const baseVisible =
    visibleIds != null
      ? visibleIds
      : visibleIdsFromTree(roots, childrenById, collapsedIds);

  const roleById: Record<string, RoleKind> = buildRoleKindById(
    Object.fromEntries(byId),
    childrenById
  );

  const top = roots.filter((r) => baseVisible.has(r));
  const baseGestao: string[] = [];
  const baseCoordenacao: string[] = [];

  for (const rootId of roots) {
    if (!baseVisible.has(rootId)) continue;
    const direct = (childrenById.get(rootId) ?? []).filter((c) =>
      baseVisible.has(c)
    );
    for (const id of direct) {
      if (roleById[id] === "manager") baseGestao.push(id);
      else if (roleById[id] === "coordinator") baseCoordenacao.push(id);
    }
  }

  baseGestao.sort((a, b) => sortByName(a, b, byId));
  baseCoordenacao.sort((a, b) => sortByName(a, b, byId));

  let gestao: string[] = baseGestao;
  let coordenacao: string[] = baseCoordenacao;

  if (presentationMode) {
    const showTier = shouldShowGestaoTierForForest(roots, childrenById, baseVisible);
    if (!showTier) {
      gestao = [];
      coordenacao = [...baseGestao, ...baseCoordenacao].sort((a, b) =>
        sortByName(a, b, byId)
      );
    } else {
      gestao = baseGestao;
      const underMgr = collectCoordinatorsUnderManagers(
        baseGestao,
        childrenById,
        baseVisible,
        roleById
      );
      const merged = new Set<string>([...baseCoordenacao, ...underMgr]);
      coordenacao = [...merged].sort((a, b) => sortByName(a, b, byId));
    }
  }

  const timeByLeader = new Map<string, string[]>();
  const candidateLeaders = [...coordenacao, ...gestao, ...top];

  for (const leaderId of candidateLeaders) {
    const direct = (childrenById.get(leaderId) ?? []).filter((c) =>
      baseVisible.has(c)
    );
    const leafs = direct.filter((c) => roleById[c] === "member");
    if (leafs.length > 0) {
      const sorted = [...leafs].sort((a, b) => sortByName(a, b, byId));
      timeByLeader.set(leaderId, sorted);
    }
  }

  const leaderOrder = candidateLeaders.filter(
    (l) => (timeByLeader.get(l) ?? []).length > 0
  );

  const primaryRootId = top[0];
  const rootRoleKind = rootPresentationRole(roleById, primaryRootId);

  return {
    top,
    gestao,
    coordenacao,
    rootRoleKind,
    timeByLeader,
    leaderOrder,
  };
}
