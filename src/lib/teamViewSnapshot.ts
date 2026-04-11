import { parseSnapshot, type Snapshot } from "../domain/snapshot.js";

const KEY = "org-studio:teamViewSnapshot";

/**
 * Persiste o snapshot atual antes de abrir `/team-view/:id` em nova aba.
 * `localStorage` é compartilhado entre abas; `sessionStorage` não serve para `window.open`.
 */
export function writeTeamViewSnapshot(snapshot: Snapshot): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(snapshot));
  } catch {
    /* quota / private mode */
  }
}

export function readTeamViewSnapshot(): Snapshot | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw == null || raw === "") return null;
    return parseSnapshot(JSON.parse(raw));
  } catch {
    return null;
  }
}
