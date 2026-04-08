import type { OrgPerson } from "../../domain/org/types.js";

export type GroupByLevelInput = {
  roots: string[];
  childrenById: Map<string, string[]>;
  byId: Map<string, OrgPerson>;
  collapsedIds?: Set<string>;
  /** Quando fornecido (foco), só incluir ids neste set. */
  visibleIds?: Set<string> | null;
};

export type LevelGroup = {
  depth: number;
  ids: string[];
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
 * Agrupa ids por nível (depth) via BFS a partir das roots.
 * Respeita collapsedIds e, quando fornecido, visibleIds (foco).
 */
export function groupByLevel(input: GroupByLevelInput): LevelGroup[] {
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

  const depthById = new Map<string, number>();
  const idsByDepth = new Map<number, string[]>();

  const q: string[] = [];
  for (const root of roots) {
    if (!baseVisible.has(root)) continue;
    depthById.set(root, 0);
    q.push(root);
  }

  while (q.length) {
    const cur = q.shift()!;
    const depth = depthById.get(cur) ?? 0;
    if (!baseVisible.has(cur)) continue;

    const list = idsByDepth.get(depth) ?? [];
    list.push(cur);
    idsByDepth.set(depth, list);

    if (collapsedIds.has(cur)) continue;

    const children = (childrenById.get(cur) ?? [])
      .slice()
      .sort((a, b) => sortByName(a, b, byId));
    for (const child of children) {
      if (!baseVisible.has(child)) continue;
      if (depthById.has(child)) continue;
      depthById.set(child, depth + 1);
      q.push(child);
    }
  }

  const depths = Array.from(idsByDepth.keys()).sort((a, b) => a - b);
  return depths.map((depth) => {
    const ids = (idsByDepth.get(depth) ?? []).slice();
    ids.sort((a, b) => sortByName(a, b, byId));
    return { depth, ids };
  });
}

