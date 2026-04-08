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
};

export type Lanes = {
  top: string[];
  gestao: string[];
  coordenacao: string[];
  /** key = leaderId (root, gerente ou coordenador), value = ids dos leafs diretos (team members) */
  timeByLeader: Map<string, string[]>;
  /** ordem dos líderes para renderizar colunas TIME (só líderes com pelo menos 1 leaf direto) */
  leaderOrder: string[];
};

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
 */
export function groupByLanes(input: GroupByLanesInput): Lanes {
  const {
    roots,
    childrenById,
    byId,
    collapsedIds = new Set<string>(),
    visibleIds = null,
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
  const gestao: string[] = [];
  const coordenacao: string[] = [];

  for (const rootId of roots) {
    if (!baseVisible.has(rootId)) continue;
    const direct = (childrenById.get(rootId) ?? []).filter((c) =>
      baseVisible.has(c)
    );
    for (const id of direct) {
      if (roleById[id] === "manager") gestao.push(id);
      else if (roleById[id] === "coordinator") coordenacao.push(id);
    }
  }

  gestao.sort((a, b) => sortByName(a, b, byId));
  coordenacao.sort((a, b) => sortByName(a, b, byId));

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

  return {
    top,
    gestao,
    coordenacao,
    timeByLeader,
    leaderOrder,
  };
}
