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

export function getInspectorVisible(): boolean {
  const v = get("inspectorVisible", (s) => s);
  if (v == null) return true;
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
