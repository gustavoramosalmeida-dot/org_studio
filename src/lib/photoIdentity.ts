/** Mesmas regras que o servidor — não pedir foto com id inválido. */

const GUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isGuid(s: string): boolean {
  return GUID_RE.test(s.trim());
}

export function isEmailOrUpn(s: string): boolean {
  const t = s.trim();
  if (t.length < 5 || !t.includes("@")) return false;
  const at = t.indexOf("@");
  if (at <= 0 || at === t.length - 1) return false;
  const domain = t.slice(at + 1);
  return domain.includes(".");
}

/** Retorna a string a usar na URL da foto ou `null` se não houver identidade Graph-válida. */
export function resolvePhotoIdentity(id: string): string | null {
  const t = id.trim();
  if (!t) return null;
  if (isEmailOrUpn(t) || isGuid(t)) return t;
  return null;
}

export type PhotoIdentityPersonFields = {
  userPrincipalName?: string | null;
  mail?: string | null;
  /** Campo legado unificado (ex.: UPN ?? mail); usado se UPN/mail ausentes. */
  email?: string | null;
  photoIdentity?: string | null;
  id?: string | null;
};

/**
 * Identidade para foto Graph: **UPN → mail → id (GUID)**.
 * Alinha UI, export PPT e `[PHOTO]` no backend.
 */
export function resolvePhotoIdentityFromPerson(
  person: PhotoIdentityPersonFields | undefined,
  fallbackNodeId?: string
): string {
  const pinned = person?.photoIdentity?.trim();
  if (pinned && (isEmailOrUpn(pinned) || isGuid(pinned))) return pinned;

  const upn = person?.userPrincipalName?.trim();
  if (upn && (isEmailOrUpn(upn) || isGuid(upn))) return upn;

  const m = person?.mail?.trim();
  if (m && (isEmailOrUpn(m) || isGuid(m))) return m;

  const legacy = person?.email?.trim();
  if (legacy && (isEmailOrUpn(legacy) || isGuid(legacy))) return legacy;

  const id = (person?.id ?? fallbackNodeId ?? "").trim();
  if (id && isGuid(id)) return id;
  return "";
}

/**
 * Avatar / export: mesma regra que `resolvePhotoIdentityFromPerson` com `nodeId` como fallback de GUID.
 */
export function getPhotoIdentityForExport(
  person: PhotoIdentityPersonFields & { id?: string } | undefined,
  nodeId: string
): string {
  return resolvePhotoIdentityFromPerson(
    person ? { ...person, id: person.id ?? nodeId } : undefined,
    nodeId
  );
}
