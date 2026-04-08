import { describe, it, expect } from "vitest";
import { loadOrgFromSnapshot } from "../../src/domain/pipeline/loadOrgFromSnapshot.js";
import type { Snapshot } from "../../src/domain/snapshot/schema.js";

describe("loadOrgFromSnapshot", () => {
  it("retorna forest, childrenById, roots e dataset", () => {
    const snapshot: Snapshot = {
      snapshotId: "demo",
      rootId: "r",
      peopleById: {
        r: { id: "r", displayName: "Root" },
        c: { id: "c", displayName: "Child" },
      },
      baselineManagerById: { r: null, c: "r" },
    };
    const result = loadOrgFromSnapshot(snapshot);
    expect(result.forest).toHaveLength(1);
    expect(result.roots).toEqual(["r"]);
    expect(result.childrenById.get("r")).toEqual(["c"]);
    expect(result.dataset.people).toHaveLength(2);
    expect(result.byId.get("r")?.displayName).toBe("Root");
  });

  it("agrega warnings de validação e buildTree (ex.: órfão)", () => {
    const snapshot: Snapshot = {
      snapshotId: "s1",
      rootId: "a",
      peopleById: {
        a: { id: "a", displayName: "A" },
        b: { id: "b", displayName: "B" },
        c: { id: "c", displayName: "C" },
      },
      baselineManagerById: { a: null, b: "a", c: "inexistente" },
    };
    const result = loadOrgFromSnapshot(snapshot);
    expect(result.warnings.some((w) => w.code === "ORPHAN_MANAGER")).toBe(true);
    expect(result.warnings.some((w) => w.meta && "personId" in w.meta && w.meta.personId === "c")).toBe(true);
    expect(result.forest.length).toBeGreaterThanOrEqual(1);
    expect(result.roots).toEqual(["a"]);
  });
});
