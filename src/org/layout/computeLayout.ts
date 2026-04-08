import type { OrgPerson } from "../../domain/org/types.js";

/** Largura do card (especificação). */
export const NODE_W = 220;
/** Altura do card (especificação). */
export const NODE_H = 90;
const GAP_X = 40;
const GAP_Y = 50;

/** Compatibilidade: mesmo que NODE_W/NODE_H para EdgesSvg e outros. */
export const CARD_WIDTH = NODE_W;
export const CARD_HEIGHT = NODE_H;

export type NodePosition = {
  x: number;
  y: number;
  depth: number;
  row: number;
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
    visible.add(id);
    if (collapsedIds.has(id)) continue;
    for (const c of childrenById.get(id) ?? []) q.push(c);
  }
  return visible;
}

export type ComputeLayoutInput = {
  roots: string[];
  childrenById: Map<string, string[]>;
  byId: Map<string, OrgPerson>;
  collapsedIds: Set<string>;
  focusVisibleIds?: Set<string> | null;
  focusLayoutRoot?: string | null;
  /** Quando fornecido (foco), só incluir ids neste set. */
  visibleIds?: Set<string> | null;
};

export type ComputeLayoutResult = {
  positions: Map<string, NodePosition>;
  orderedIds: string[];
  edges: Array<[string, string]>;
  bounds: { width: number; height: number };
};

/**
 * Layout puro: BFS por níveis (depth), posições determinísticas.
 * x = row * (NODE_W + GAP_X), y = depth * (NODE_H + GAP_Y).
 * Respeita collapsedIds e focusVisibleIds/focusLayoutRoot.
 */
export function computeLayout(input: ComputeLayoutInput): ComputeLayoutResult {
  const {
    roots,
    childrenById,
    byId,
    collapsedIds,
    focusVisibleIds,
    focusLayoutRoot,
    visibleIds: visibleIdsOverride,
  } = input;

  const visible =
    visibleIdsOverride != null
      ? visibleIdsOverride
      : focusVisibleIds != null && focusLayoutRoot != null
        ? focusVisibleIds
        : visibleIdsFromTree(roots, childrenById, collapsedIds);
  const layoutRoots = focusLayoutRoot != null ? [focusLayoutRoot] : roots;

  const depthMap = new Map<string, number>();
  const rowsByDepth = new Map<number, string[]>();
  const q = [...layoutRoots];
  for (const r of layoutRoots) depthMap.set(r, 0);

  while (q.length) {
    const cur = q.shift()!;
    const d = depthMap.get(cur) ?? 0;
    if (focusVisibleIds == null && collapsedIds.has(cur)) continue;
    const kids = (childrenById.get(cur) ?? [])
      .slice()
      .sort((a, b) => sortByName(a, b, byId));
    for (const k of kids) {
      if (!visible.has(k)) continue;
      if (depthMap.has(k)) continue;
      depthMap.set(k, d + 1);
      q.push(k);
    }
  }

  for (const [id, d] of depthMap.entries()) {
    if (!visible.has(id)) continue;
    const arr = rowsByDepth.get(d) ?? [];
    arr.push(id);
    rowsByDepth.set(d, arr);
  }

  const positions = new Map<string, NodePosition>();
  const orderedIds: string[] = [];
  let maxX = 0;
  let maxY = 0;

  for (const [depth, ids] of rowsByDepth.entries()) {
    ids.sort((a, b) => sortByName(a, b, byId));
    ids.forEach((id, row) => {
      const x = row * (NODE_W + GAP_X);
      const y = depth * (NODE_H + GAP_Y);
      positions.set(id, { x, y, depth, row });
      orderedIds.push(id);
      maxX = Math.max(maxX, x + NODE_W);
      maxY = Math.max(maxY, y + NODE_H);
    });
  }

  const edges: Array<[string, string]> = [];
  for (const [parentId, childIds] of childrenById.entries()) {
    if (!visible.has(parentId)) continue;
    if (focusVisibleIds == null && collapsedIds.has(parentId)) continue;
    for (const c of childIds) {
      if (!visible.has(c)) continue;
      edges.push([parentId, c]);
    }
  }

  const bounds = {
    width: maxX + GAP_X,
    height: maxY + GAP_Y,
  };

  return { positions, orderedIds, edges, bounds };
}
