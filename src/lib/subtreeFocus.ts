import type { OrgPerson } from "../domain/org/types.js";

/**
 * Path from id up to root (inclusive). Root first.
 */
export function pathToRoot(
  startId: string,
  byId: Map<string, OrgPerson>
): string[] {
  const path: string[] = [];
  let cur: string | null = startId;
  const seen = new Set<string>();
  while (cur && !seen.has(cur)) {
    seen.add(cur);
    path.push(cur);
    const managerId: string | null | undefined = byId.get(cur)?.managerId;
    cur = managerId ?? null;
  }
  return path.reverse(); // root first
}

/**
 * Subtree of id (id + all descendants via childrenById).
 */
export function subtree(
  startId: string,
  childrenById: Map<string, string[]>
): Set<string> {
  const out = new Set<string>();
  const q = [startId];
  while (q.length) {
    const id = q.shift()!;
    out.add(id);
    for (const c of childrenById.get(id) ?? []) q.push(c);
  }
  return out;
}

/**
 * Subtree + path to root: ideal for "focus on selected" view.
 */
export function subtreePlusPathToRoot(
  startId: string,
  byId: Map<string, OrgPerson>,
  childrenById: Map<string, string[]>
): { visibleIds: Set<string>; layoutRoot: string } {
  const path = pathToRoot(startId, byId);
  const pathSet = new Set(path);
  const sub = subtree(startId, childrenById);
  const visibleIds = new Set<string>([...pathSet, ...sub]);
  const layoutRoot = path[0] ?? startId;
  return { visibleIds, layoutRoot };
}
