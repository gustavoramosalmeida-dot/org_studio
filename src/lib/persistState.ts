import type { BoardTimeManualState } from "./boardTimeManual.js";

const PREFIX = "org-studio:";

function get<T>(key: string, parse: (s: string) => T): T | null {
  try {
    const s = localStorage.getItem(PREFIX + key);
    return s == null ? null : parse(s);
  } catch {
    return null;
  }
}

function set(key: string, value: string): void {
  try {
    localStorage.setItem(PREFIX + key, value);
  } catch {
    // ignore
  }
}

export function getCollapsedIds(): string[] {
  const raw = get("collapsedIds", (s) => s);
  if (raw == null) return [];
  try {
    const arr = JSON.parse(raw) as unknown;
    return Array.isArray(arr) && arr.every((x) => typeof x === "string") ? arr : [];
  } catch {
    return [];
  }
}

export function setCollapsedIds(ids: string[]): void {
  set("collapsedIds", JSON.stringify(ids));
}

export function getPresentationMode(): boolean {
  const v = get("presentationMode", (s) => s);
  return v === "true";
}

export function setPresentationMode(value: boolean): void {
  set("presentationMode", String(value));
}

export function getSearchQuery(): string {
  return get("searchQuery", (s) => s) ?? "";
}

export function setSearchQuery(value: string): void {
  set("searchQuery", value);
}

/**
 * Persistido em `org-studio:inspectorVisible`.
 * Sem valor salvo: Inspector **aberto** só em `vite` dev (`npm run dev`), não em build de produção nem em Vitest
 * (`MODE === "test"`), para EC2/prod iniciarem fechados e testes não dependerem do painel visível.
 */
export function getInspectorVisible(): boolean {
  const v = get("inspectorVisible", (s) => s);
  if (v == null) {
    const env = typeof import.meta !== "undefined" ? import.meta.env : undefined;
    const devUi =
      env?.DEV === true && env?.MODE !== "test" && env?.PROD !== true;
    return devUi;
  }
  return v === "true";
}

export function setInspectorVisible(value: boolean): void {
  set("inspectorVisible", String(value));
}

export function getUseDomainModel(): boolean {
  const v = get("useDomainModel", (s) => s);
  return v !== "false"; // default true in dev
}

export function setUseDomainModel(value: boolean): void {
  set("useDomainModel", String(value));
}

export function getBoardTimeManual(snapshotId: string): BoardTimeManualState {
  const raw = get(`boardTimeManual:${snapshotId}`, (s) => s);
  if (raw == null) return { transfers: {}, promotedToCoordinator: {} };
  try {
    const o = JSON.parse(raw) as unknown;
    if (!o || typeof o !== "object" || Array.isArray(o)) return { transfers: {}, promotedToCoordinator: {} };
    const x = o as Record<string, unknown>;
    const transfers = x.transfers;
    const promoted = x.promotedToCoordinator;
    return {
      transfers:
        transfers && typeof transfers === "object" && !Array.isArray(transfers)
          ? (transfers as BoardTimeManualState["transfers"])
          : {},
      promotedToCoordinator:
        promoted && typeof promoted === "object" && !Array.isArray(promoted)
          ? (promoted as BoardTimeManualState["promotedToCoordinator"])
          : {},
    };
  } catch {
    return { transfers: {}, promotedToCoordinator: {} };
  }
}

export function setBoardTimeManual(snapshotId: string, state: BoardTimeManualState): void {
  try {
    set(`boardTimeManual:${snapshotId}`, JSON.stringify(state));
  } catch {
    // ignore
  }
}
