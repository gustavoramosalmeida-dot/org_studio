import { describe, it, expect } from "vitest";
import { snapshotToOrgDataset } from "../../src/domain/adapters/snapshotToOrgDataset.js";
import type { Snapshot } from "../../src/domain/snapshot/schema.js";

describe("snapshotToOrgDataset", () => {
  it("mapeia managerId a partir de baselineManagerById", () => {
    const snapshot: Snapshot = {
      snapshotId: "s1",
      rootId: "r",
      peopleById: {
        r: { id: "r", displayName: "Root" },
        c: { id: "c", displayName: "Child" },
      },
      baselineManagerById: { r: null, c: "r" },
    };
    const dataset = snapshotToOrgDataset(snapshot);
    expect(dataset.people).toHaveLength(2);
    const root = dataset.people.find((p) => p.id === "r");
    const child = dataset.people.find((p) => p.id === "c");
    expect(root?.managerId).toBeNull();
    expect(child?.managerId).toBe("r");
  });

  it("armazena mail e UPN; email legado e photoIdentity = UPN primeiro", () => {
    const snapshot: Snapshot = {
      snapshotId: "s1",
      rootId: "a",
      peopleById: {
        a: {
          id: "a",
          displayName: "A",
          mail: "a@co.com",
          userPrincipalName: "a@tenant.com",
        },
        b: { id: "b", displayName: "B", userPrincipalName: "b@tenant.com" },
        c: { id: "c", displayName: "C" },
      },
      baselineManagerById: { a: null, b: null, c: null },
    };
    const dataset = snapshotToOrgDataset(snapshot);
    const pa = dataset.people.find((p) => p.id === "a");
    expect(pa?.mail).toBe("a@co.com");
    expect(pa?.userPrincipalName).toBe("a@tenant.com");
    expect(pa?.email).toBe("a@tenant.com");
    expect(pa?.photoIdentity).toBe("a@tenant.com");
    expect(dataset.people.find((p) => p.id === "b")?.email).toBe("b@tenant.com");
    expect(dataset.people.find((p) => p.id === "c")?.email).toBeUndefined();
  });

  it("normaliza espaços em mail e userPrincipalName", () => {
    const snapshot: Snapshot = {
      snapshotId: "s1",
      rootId: "a",
      peopleById: {
        a: {
          id: "a",
          displayName: "A",
          mail: "  a@co.com  ",
        },
        b: {
          id: "b",
          displayName: "B",
          userPrincipalName: "  b@tenant.com  ",
        },
      },
      baselineManagerById: { a: null, b: null },
    };
    const dataset = snapshotToOrgDataset(snapshot);
    expect(dataset.people.find((p) => p.id === "a")?.email).toBe("a@co.com");
    expect(dataset.people.find((p) => p.id === "b")?.email).toBe("b@tenant.com");
  });

  it("rootIds é [snapshot.rootId]", () => {
    const snapshot: Snapshot = {
      snapshotId: "x",
      rootId: "ricardo",
      peopleById: {
        ricardo: { id: "ricardo", displayName: "Ricardo" },
      },
      baselineManagerById: { ricardo: null },
    };
    const dataset = snapshotToOrgDataset(snapshot);
    expect(dataset.rootIds).toEqual(["ricardo"]);
    expect(dataset.source).toBe("microsoft-graph");
    expect(dataset.meta).toMatchObject({ snapshotId: "x" });
  });
});
