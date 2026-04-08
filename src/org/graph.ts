import type { Snapshot } from "../domain/snapshot";

export type ManagerMap = Record<string, string | null>;

export type Direction = "below" | "above" | "both";

export function effectiveManagerMap(
  snapshot: Snapshot,
  override?: ManagerMap
): ManagerMap {
  const out: ManagerMap = { ...(snapshot.baselineManagerById as ManagerMap) };
  if (override) {
    for (const [k, v] of Object.entries(override)) out[k] = v ?? null;
  }
  return out;
}

export function buildChildrenIndex(managerById: ManagerMap): Map<string, string[]> {
  const children = new Map<string, string[]>();
  for (const [id, mgr] of Object.entries(managerById)) {
    if (!mgr) continue;
    const arr = children.get(mgr) ?? [];
    arr.push(id);
    children.set(mgr, arr);
  }
  return children;
}

export function ancestorsUpTo(
  startId: string,
  managerById: ManagerMap,
  depth: number
): string[] {
  const res: string[] = [];
  let cur = startId;
  for (let i = 0; i < depth; i++) {
    const m = managerById[cur];
    if (!m) break;
    res.push(m);
    cur = m;
  }
  return res;
}

export function descendantsUpTo(
  startId: string,
  childrenIndex: Map<string, string[]>,
  depth: number
): string[] {
  const res: string[] = [];
  let frontier = [startId];

  for (let d = 0; d < depth; d++) {
    const next: string[] = [];
    for (const node of frontier) {
      const kids = childrenIndex.get(node) ?? [];
      for (const k of kids) {
        res.push(k);
        next.push(k);
      }
    }
    frontier = next;
    if (frontier.length === 0) break;
  }
  return res;
}

export function fanSet(
  focusId: string,
  managerById: ManagerMap,
  depth: number,
  direction: Direction
): Set<string> {
  const childrenIndex = buildChildrenIndex(managerById);
  const set = new Set<string>();
  set.add(focusId);

  if (direction === "above" || direction === "both") {
    for (const a of ancestorsUpTo(focusId, managerById, depth)) set.add(a);
  }
  if (direction === "below" || direction === "both") {
    for (const d of descendantsUpTo(focusId, childrenIndex, depth)) set.add(d);
  }

  return set;
}