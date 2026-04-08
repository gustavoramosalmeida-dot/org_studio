import type { OrgDataset, OrgPerson } from "../domain/org/types.js";

const NODE_ID_ATTR = "data-nodeid";

/**
 * Retorna true se maybeChildId é descendente de parentId (transitivamente).
 * Usado para evitar ciclo: não permitir dropar em um descendente.
 */
export function isDescendant(
  parentId: string,
  maybeChildId: string,
  childrenById: Map<string, string[]>
): boolean {
  if (parentId === maybeChildId) return true;
  const q = [...(childrenById.get(parentId) ?? [])];
  const seen = new Set<string>();
  while (q.length) {
    const id = q.shift()!;
    if (id === maybeChildId) return true;
    if (seen.has(id)) continue;
    seen.add(id);
    for (const c of childrenById.get(id) ?? []) q.push(c);
  }
  return false;
}

/**
 * Retorna novo dataset com uma pessoa tendo novo managerId.
 * Não altera o contrato do domain; apenas produz novo objeto.
 */
export function reparentDataset(
  dataset: OrgDataset,
  personId: string,
  newManagerId: string | null
): OrgDataset {
  const people: OrgPerson[] = dataset.people.map((p) =>
    p.id === personId ? { ...p, managerId: newManagerId } : p
  );
  return { ...dataset, people };
}

/**
 * Detecta o id do nó que contém o ponto (x, y) a partir de bounding boxes.
 * orderedIds: ids na ordem de render (último = topo visual); percorre de trás para frente.
 * nodeEls: mapa id -> HTMLElement (refs dos cards).
 * draggedId: ignorado (não retorna o nó arrastado).
 */
export function detectDropTarget(
  clientX: number,
  clientY: number,
  orderedIds: string[],
  nodeEls: Map<string, HTMLElement>,
  draggedId: string | null
): string | null {
  for (let i = orderedIds.length - 1; i >= 0; i--) {
    const id = orderedIds[i]!;
    if (id === draggedId) continue;
    const el = nodeEls.get(id);
    if (!el) continue;
    const r = el.getBoundingClientRect();
    if (clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom) return id;
  }
  return null;
}

export { NODE_ID_ATTR };
