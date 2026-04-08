import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SNAPSHOT_PATH = path.join(__dirname, "..", "..", "public", "snapshots", "demo-120.json");

describe("demo-120.json", () => {
  it("existe e tem 120 pessoas, 120 entradas em baselineManagerById, rootId válido e managers existentes", () => {
    const raw = readFileSync(SNAPSHOT_PATH, "utf8");
    const snapshot = JSON.parse(raw) as {
      snapshotId: string;
      rootId: string;
      peopleById: Record<string, unknown>;
      baselineManagerById: Record<string, string | null>;
    };

    expect(snapshot.snapshotId).toBe("demo-120");
    expect(snapshot.rootId).toBe("ricardo");

    const peopleIds = Object.keys(snapshot.peopleById);
    const managerIds = Object.keys(snapshot.baselineManagerById);

    expect(peopleIds).toHaveLength(120);
    expect(managerIds).toHaveLength(120);

    expect(snapshot.peopleById[snapshot.rootId]).toBeDefined();

    const idSet = new Set(peopleIds);
    for (const id of managerIds) {
      expect(idSet.has(id)).toBe(true);
    }
    for (const managerId of Object.values(snapshot.baselineManagerById)) {
      if (managerId != null) {
        expect(idSet.has(managerId)).toBe(true);
      }
    }
  });
});
