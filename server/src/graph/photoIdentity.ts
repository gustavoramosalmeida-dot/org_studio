/** GUID v4 (aceita qualquer variante comum do Graph). */
const GUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isGuid(s: string): boolean {
  return GUID_RE.test(s.trim());
}

/** Email ou UPN mínimo para `/users/{id}` no Graph. */
export function isEmailOrUpn(s: string): boolean {
  const t = s.trim();
  if (t.length < 5 || !t.includes("@")) return false;
  const at = t.indexOf("@");
  if (at <= 0 || at === t.length - 1) return false;
  const domain = t.slice(at + 1);
  return domain.includes(".");
}

/**
 * Identidade aceita pelo Graph em `/users/{id}/photo` (GUID ou mail/UPN).
 * Outros valores (ex.: id interno "caio") geram 400 InvalidTargetIdentity.
 */
export function isValidPhotoIdentity(raw: string): boolean {
  const t = raw.trim();
  if (!t) return false;
  return isGuid(t) || isEmailOrUpn(t);
}

export type PhotoIdentityType = "guid" | "email" | "invalid";

/** Para logs/trace: classifica identidade antes do Graph. */
export function getPhotoIdentityType(raw: string): PhotoIdentityType {
  const t = raw.trim();
  if (!t) return "invalid";
  if (isGuid(t)) return "guid";
  if (isEmailOrUpn(t)) return "email";
  return "invalid";
}
