import type { OrgPerson } from "../domain/org/types.js";

export type OrgStudioUrlBootstrap = {
  /** Se true, não persistir presentation / inspector / graphRootEmail nesta aba. */
  hasOverrides: boolean;
  rootEmail?: string;
  presentation?: boolean;
  inspector?: boolean;
  /** Só true se `autoUpdate=1` na URL. */
  autoUpdate: boolean;
};

function parseBoolParam(
  raw: string | null
): boolean | undefined {
  if (raw == null) return undefined;
  const s = raw.trim().toLowerCase();
  if (s === "1" || s === "true" || s === "yes") return true;
  if (s === "0" || s === "false" || s === "no") return false;
  return undefined;
}

export function isValidRootEmail(email: string): boolean {
  const t = email.trim();
  return t.includes("@") && t.includes(".") && t.length > 4;
}

/**
 * Lê querystring para overrides de sessão (drill-down em nova aba).
 * Não persiste em localStorage — consumidor deve respeitar `hasOverrides`.
 */
export function parseOrgStudioSearchParams(
  search: string = typeof window !== "undefined" ? window.location.search : ""
): OrgStudioUrlBootstrap {
  const p = new URLSearchParams(search);
  const rootRaw = p.get("rootEmail");
  const rootEmail = rootRaw?.trim() || undefined;
  const presentation = parseBoolParam(p.get("presentation"));
  const inspector = parseBoolParam(p.get("inspector"));
  const autoParam = p.get("autoUpdate");
  const autoUpdate = autoParam === "1" || autoParam?.toLowerCase() === "true";

  const hasOverrides =
    rootEmail != null ||
    presentation !== undefined ||
    inspector !== undefined ||
    autoParam !== null;

  return {
    hasOverrides,
    rootEmail,
    presentation,
    inspector,
    autoUpdate,
  };
}

/**
 * Email/UPN para query `rootEmail` no Graph: **UPN → mail → email legado**.
 */
export function resolveRootEmailForGraph(person: OrgPerson | undefined): string | null {
  const u = person?.userPrincipalName?.trim();
  if (u && isValidRootEmail(u)) return u;
  const m = person?.mail?.trim();
  if (m && isValidRootEmail(m)) return m;
  const e = person?.email?.trim();
  if (e && isValidRootEmail(e)) return e;
  return null;
}

export function buildCoordinatorDrilldownUrl(rootEmail: string): string {
  const qs = new URLSearchParams({
    rootEmail: rootEmail.trim(),
    presentation: "1",
    inspector: "0",
    autoUpdate: "1",
  });
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const path = typeof window !== "undefined" ? window.location.pathname || "/" : "/";
  return `${origin}${path}?${qs.toString()}`;
}

/** Contexto opcional ao abrir `/team-view/:id` a partir do board (query estável). */
export type TeamViewOpenContext = {
  presentation: boolean;
  /** Intenção de tela cheia (o browser pode bloquear `requestFullscreen` sem gesto na nova aba). */
  fullscreen: boolean;
};

/**
 * URL absoluta da visão de time com query opcional (`presentation`, `fullscreen`).
 */
export function buildTeamViewUrl(
  leaderId: string,
  ctx?: Partial<TeamViewOpenContext>
): string {
  const path = `/team-view/${encodeURIComponent(leaderId)}`;
  const qs = new URLSearchParams();
  if (ctx?.presentation) qs.set("presentation", "1");
  if (ctx?.fullscreen) qs.set("fullscreen", "1");
  const q = qs.toString();
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  return q ? `${origin}${path}?${q}` : `${origin}${path}`;
}

/** Lê query da rota `/team-view/...` (pathname ignorado). */
export function parseTeamViewOpenContext(
  search: string = typeof window !== "undefined" ? window.location.search : ""
): TeamViewOpenContext {
  const p = new URLSearchParams(search);
  return {
    presentation: parseBoolParam(p.get("presentation")) === true,
    fullscreen: parseBoolParam(p.get("fullscreen")) === true,
  };
}
