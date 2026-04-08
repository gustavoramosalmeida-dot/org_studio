import type { OrgDataset, OrgNode, OrgPerson } from "./types.js";
import { warn, type OrgWarning } from "./warnings.js";
import { validateDataset } from "./validateDataset.js";

export type BuildTreeResult = {
  forest: OrgNode[];
  roots: string[];
  childrenById: Map<string, string[]>;
  byId: Map<string, OrgPerson>;
  warnings: OrgWarning[];
};

/**
 * Constrói floresta (OrgNode[]) a partir do dataset e byId.
 * - Suporta rootIds explícitos ou infere (managerId null/undefined ou inexistente).
 * - Detecta ciclos via DFS e quebra a ligação (warning).
 * - Órfãos (managerId inexistente) viram raiz (warning).
 */
export function buildTree(
  dataset: OrgDataset,
  byId: Map<string, OrgPerson>
): BuildTreeResult {
  const warnings: OrgWarning[] = [];
  const childrenById = new Map<string, string[]>();

  for (const p of dataset.people) {
    const managerId = p.managerId ?? null;
    if (managerId === null || managerId === undefined || managerId === "") {
      continue;
    }
    if (!byId.has(managerId)) {
      warnings.push(
        warn("ORPHAN_MANAGER", `managerId inexistente: ${managerId} para id ${p.id}`, {
          personId: p.id,
          managerId,
        })
      );
      continue;
    }
    const arr = childrenById.get(managerId) ?? [];
    arr.push(p.id);
    childrenById.set(managerId, arr);
  }

  const roots = inferRoots(dataset, byId, childrenById);

  const cycleBroken = detectAndBreakCycles(childrenById, byId, warnings);
  const childrenAfterCycle = cycleBroken;

  const nodeById = new Map<string, OrgNode>();

  function buildNode(id: string, depth: number, path: string[]): OrgNode {
    const existing = nodeById.get(id);
    if (existing) return existing;

    const person = byId.get(id);
    if (!person) {
      throw new Error(`buildTree: person not in byId: ${id}`);
    }

    const childIds = childrenAfterCycle.get(id) ?? [];
    const newPath = [...path, id];
    const children: OrgNode[] = childIds.map((cid) =>
      buildNode(cid, depth + 1, newPath)
    );

    const node: OrgNode = {
      person,
      children,
      depth,
      path: newPath,
    };
    nodeById.set(id, node);
    return node;
  }

  const forest: OrgNode[] = roots.map((rid) => buildNode(rid, 0, []));

  return {
    forest,
    roots,
    childrenById: childrenAfterCycle,
    byId,
    warnings,
  };
}

/**
 * Pipeline puro: valida input e constrói árvore. Sem side-effects.
 * Útil para uso no worker e fallback síncrono.
 */
export function buildTreePure(input: unknown): BuildTreeResult & { dataset: OrgDataset } {
  const v = validateDataset(input);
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

function inferRoots(
  dataset: OrgDataset,
  byId: Map<string, OrgPerson>,
  childrenById: Map<string, string[]>
): string[] {
  if (dataset.rootIds != null && dataset.rootIds.length > 0) {
    return dataset.rootIds.filter((id) => byId.has(id));
  }

  const hasIncoming = new Set<string>();
  for (const childIds of childrenById.values()) {
    for (const c of childIds) hasIncoming.add(c);
  }

  const roots: string[] = [];
  for (const p of dataset.people) {
    if (!byId.has(p.id)) continue;
    if (!hasIncoming.has(p.id)) roots.push(p.id);
  }
  return roots.length > 0 ? roots : Array.from(byId.keys());
}

/**
 * DFS para detectar ciclos. Quando encontra ciclo, remove o arco que fecha o ciclo.
 * Retorna novo childrenById com arcos de ciclo removidos.
 */
function detectAndBreakCycles(
  childrenById: Map<string, string[]>,
  byId: Map<string, OrgPerson>,
  warnings: OrgWarning[]
): Map<string, string[]> {
  const result = new Map<string, string[]>();

  for (const [parentId, childIds] of childrenById.entries()) {
    result.set(parentId, [...childIds]);
  }

  const visited = new Set<string>();
  const stack = new Set<string>();

  function visit(id: string, path: string[]): void {
    if (stack.has(id)) {
      warnings.push(
        warn("CYCLE_DETECTED", `Ciclo detectado envolvendo id: ${id}`, {
          path: [...path, id],
          cycleStart: id,
        })
      );
      const parent = path[path.length - 1];
      if (parent !== undefined) {
        const arr = result.get(parent);
        if (arr) {
          const next = arr.filter((c) => c !== id);
          result.set(parent, next);
        }
      }
      return;
    }
    if (visited.has(id)) return;

    visited.add(id);
    stack.add(id);
    const childIds = result.get(id) ?? [];
    for (const c of childIds) {
      visit(c, [...path, id]);
    }
    stack.delete(id);
  }

  for (const id of byId.keys()) {
    visit(id, []);
  }

  return result;
}
