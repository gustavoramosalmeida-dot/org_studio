import { describe, it, expect } from "vitest";
import { reparentDataset } from "../../src/lib/graphOps.js";
import type { OrgDataset } from "../../src/domain/org/types.js";

describe("reparentDataset", () => {
  const baseDataset: OrgDataset = {
    generatedAt: new Date().toISOString(),
    source: "manual",
    rootIds: ["root"],
    people: [
      { id: "root", displayName: "Root", managerId: null },
      { id: "a", displayName: "A", managerId: "root" },
      { id: "b", displayName: "B", managerId: "root" },
      { id: "c", displayName: "C", managerId: "a" },
    ],
  };

  it("altera managerId da pessoa indicada", () => {
    const out = reparentDataset(baseDataset, "c", "b");
    const c = out.people.find((p) => p.id === "c");
    expect(c?.managerId).toBe("b");
    const a = out.people.find((p) => p.id === "a");
    expect(a?.managerId).toBe("root");
  });

  it("não altera outras pessoas", () => {
    const out = reparentDataset(baseDataset, "c", "b");
    expect(out.people.length).toBe(baseDataset.people.length);
    expect(out.people.find((p) => p.id === "root")?.managerId).toBeNull();
    expect(out.people.find((p) => p.id === "a")?.managerId).toBe("root");
    expect(out.people.find((p) => p.id === "b")?.managerId).toBe("root");
  });

  it("permite reparentar para null (virar raiz)", () => {
    const out = reparentDataset(baseDataset, "a", null);
    const a = out.people.find((p) => p.id === "a");
    expect(a?.managerId).toBeNull();
  });

  it("retorna novo objeto (não muta o input)", () => {
    const out = reparentDataset(baseDataset, "c", "b");
    expect(out).not.toBe(baseDataset);
    expect(out.people).not.toBe(baseDataset.people);
    expect(baseDataset.people.find((p) => p.id === "c")?.managerId).toBe("a");
  });
});
