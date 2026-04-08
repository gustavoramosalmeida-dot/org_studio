import type { Snapshot } from "./snapshot/schema.js";

export type ManagerMap = Record<string, string | null>;

/**
 * Manager final: baseline + overlay (shadow). Normalizado para evitar ids órfãos após refresh:
 * - só mantém keys que existem em peopleById;
 * - se managerId não existir em peopleById, vira null.
 */
export function getEffectiveManagerById(
  snapshot: Snapshot,
  shadowManagerById?: ManagerMap | null
): ManagerMap {
  const peopleIds = new Set(Object.keys(snapshot.peopleById));
  const base = snapshot.baselineManagerById as ManagerMap;
  const out: ManagerMap = {};

  for (const id of peopleIds) {
    let managerId: string | null = base[id] ?? null;
    if (shadowManagerById != null && id in shadowManagerById) {
      managerId = shadowManagerById[id] ?? null;
    }
    if (managerId !== null && !peopleIds.has(managerId)) {
      managerId = null;
    }
    out[id] = managerId;
  }
  return out;
}

/**
 * Constrói mapa de subordinados diretos por manager a partir de managerById.
 * Considera apenas ids presentes em peopleById.
 */
export function buildDirectReportsByManager(
  peopleById: Record<string, unknown>,
  managerById: ManagerMap
): Map<string, string[]> {
  const peopleIds = new Set(Object.keys(peopleById));
  const directReports = new Map<string, string[]>();

  for (const [id, managerId] of Object.entries(managerById)) {
    if (!managerId || !peopleIds.has(id) || !peopleIds.has(managerId)) continue;
    const arr = directReports.get(managerId) ?? [];
    arr.push(id);
    directReports.set(managerId, arr);
  }
  return directReports;
}

export type RoleKind = "manager" | "coordinator" | "member";

/**
 * Classifica cada pessoa por papel na hierarquia (sem usar jobTitle):
 * - member: 0 subordinados diretos
 * - coordinator: tem subordinados e todos são members (ninguém tem subordinados)
 * - manager: tem subordinados e pelo menos 1 subordinado tem subordinados
 * Determinístico; usar após snapshot/childrenById mudar.
 */
export function buildRoleKindById(
  peopleById: Record<string, unknown>,
  directReportsByManager: Map<string, string[]>
): Record<string, RoleKind> {
  const ids = Object.keys(peopleById);
  const roleById: Record<string, RoleKind> = {};
  const directReports = (id: string) => directReportsByManager.get(id) ?? [];

  for (const id of ids) {
    roleById[id] = "member";
  }
  for (const id of ids) {
    const children = directReports(id);
    if (children.length === 0) continue;
    const hasChildLeader = children.some(
      (cid) => directReports(cid).length > 0
    );
    roleById[id] = hasChildLeader ? "manager" : "coordinator";
  }
  return roleById;
}

/**
 * Subordinados diretos de um líder que são members (não lideram ninguém).
 * Usar para montar a coluna TIME do líder: só exibe os "team members diretos".
 */
export function getDirectMemberIds(
  leaderId: string,
  directReportsByManager: Map<string, string[]>,
  roleById: Record<string, RoleKind>
): string[] {
  const directIds = directReportsByManager.get(leaderId) ?? [];
  return directIds.filter((id) => roleById[id] === "member");
}

/**
 * Members do recorte que não estão em nenhuma coluna TIME (não são subordinados diretos de nenhum líder exibido).
 * Usar para exibir a seção "SEM LÍDER (dados incompletos)".
 */
export function getOrphanMemberIds(
  allVisibleIds: Set<string>,
  roleById: Record<string, RoleKind>,
  membersCovered: Set<string>
): string[] {
  return [...allVisibleIds].filter(
    (id) => roleById[id] === "member" && !membersCovered.has(id)
  );
}

/**
 * Verdadeiro se e somente se o manager tem pelo menos 1 subordinado direto.
 * Usar para exibir bloco TIME / Coordenação apenas para coordenadores.
 */
export function hasDirectReports(
  managerId: string,
  directReportsByManager: Map<string, string[]>
): boolean {
  return (directReportsByManager.get(managerId)?.length ?? 0) > 0;
}

/**
 * Normaliza o shadow após refresh do snapshot: remove keys que não existem em peopleById
 * e zera managerId cujo valor não exista em peopleById.
 * Chamar ao receber novo snapshot: setShadowManagerById(prev => normalizeShadow(prev, snapshot.peopleById)).
 */
export function normalizeShadow(
  shadowManagerById: ManagerMap | null | undefined,
  peopleById: Record<string, unknown>
): ManagerMap | null {
  if (shadowManagerById == null || Object.keys(shadowManagerById).length === 0) {
    return null;
  }
  const peopleIds = new Set(Object.keys(peopleById));
  const out: ManagerMap = {};
  for (const [id, managerId] of Object.entries(shadowManagerById)) {
    if (!peopleIds.has(id)) continue;
    const validManagerId =
      managerId != null && managerId !== "" && peopleIds.has(managerId) ? managerId : null;
    out[id] = validManagerId;
  }
  return Object.keys(out).length > 0 ? out : null;
}
