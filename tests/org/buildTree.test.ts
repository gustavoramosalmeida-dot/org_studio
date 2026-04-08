import { describe, it, expect } from "vitest";
import { validateDataset } from "../../src/domain/org/validateDataset.js";
import { buildTree } from "../../src/domain/org/buildTree.js";

describe("buildTree", () => {
  it("1 raiz, 2 níveis — forest com um nó raiz e filhos", () => {
    const input = {
      generatedAt: "2025-01-01T00:00:00Z",
      source: "manual",
      people: [
        { id: "r", displayName: "Root", managerId: null },
        { id: "c1", displayName: "Child1", managerId: "r" },
        { id: "c2", displayName: "Child2", managerId: "r" },
      ],
    };
    const { dataset, byId } = validateDataset(input);
    const { forest, roots, childrenById, warnings } = buildTree(dataset, byId);
    expect(warnings).toHaveLength(0);
    expect(roots).toEqual(["r"]);
    expect(forest).toHaveLength(1);
    expect(forest[0].person.id).toBe("r");
    expect(forest[0].depth).toBe(0);
    expect(forest[0].path).toEqual(["r"]);
    expect(forest[0].children).toHaveLength(2);
    expect(childrenById.get("r")).toEqual(expect.arrayContaining(["c1", "c2"]));
  });

  it("múltiplas raízes — forest com vários nós raiz", () => {
    const input = {
      generatedAt: "2025-01-01T00:00:00Z",
      source: "manual",
      people: [
        { id: "a", displayName: "A", managerId: null },
        { id: "b", displayName: "B", managerId: null },
        { id: "c", displayName: "C", managerId: "a" },
      ],
    };
    const { dataset, byId } = validateDataset(input);
    const { forest, roots, warnings } = buildTree(dataset, byId);
    expect(warnings).toHaveLength(0);
    expect(roots.sort()).toEqual(["a", "b"]);
    expect(forest).toHaveLength(2);
  });

  it("órfão (managerId inexistente) — warning e pessoa vira raiz", () => {
    const input = {
      generatedAt: "2025-01-01T00:00:00Z",
      source: "manual",
      people: [
        { id: "a", displayName: "A", managerId: null },
        { id: "b", displayName: "B", managerId: "inexistente" },
      ],
    };
    const { dataset, byId } = validateDataset(input);
    const { forest, roots, warnings } = buildTree(dataset, byId);
    expect(warnings.some((w) => w.code === "ORPHAN_MANAGER")).toBe(true);
    expect(warnings.find((w) => w.code === "ORPHAN_MANAGER")?.meta).toMatchObject({
      personId: "b",
      managerId: "inexistente",
    });
    expect(roots).toContain("a");
    expect(roots).toContain("b");
    expect(forest).toHaveLength(2);
  });

  it("ciclo A→B→A — não trava, warning e quebra uma ligação", () => {
    const input = {
      generatedAt: "2025-01-01T00:00:00Z",
      source: "manual",
      people: [
        { id: "a", displayName: "A", managerId: "b" },
        { id: "b", displayName: "B", managerId: "a" },
      ],
    };
    const { dataset, byId } = validateDataset(input);
    const { forest, roots, childrenById, warnings } = buildTree(dataset, byId);
    expect(warnings.some((w) => w.code === "CYCLE_DETECTED")).toBe(true);
    expect(forest.length).toBeGreaterThanOrEqual(1);
    const hasNoCycle = (): boolean => {
      const visited = new Set<string>();
      const stack = new Set<string>();
      function visit(id: string): boolean {
        if (stack.has(id)) return false;
        if (visited.has(id)) return true;
        visited.add(id);
        stack.add(id);
        for (const c of childrenById.get(id) ?? []) {
          if (!visit(c)) return false;
        }
        stack.delete(id);
        return true;
      }
      for (const id of byId.keys()) {
        if (!visit(id)) return false;
      }
      return true;
    };
    expect(hasNoCycle()).toBe(true);
  });

  it("duplicidade de id (validateDataset) — buildTree recebe byId sem duplicata", () => {
    const input = {
      generatedAt: "2025-01-01T00:00:00Z",
      source: "manual",
      people: [
        { id: "a", displayName: "A", managerId: null },
        { id: "a", displayName: "A2", managerId: null },
      ],
    };
    const { dataset, byId, warnings } = validateDataset(input);
    expect(warnings).toHaveLength(1);
    const result = buildTree(dataset, byId);
    expect(result.forest).toHaveLength(1);
    expect(result.forest[0].person.displayName).toBe("A");
  });
});
