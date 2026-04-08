import { describe, it, expect } from "vitest";
import { validateDataset } from "../../src/domain/org/validateDataset.js";

describe("validateDataset", () => {
  it("aceita dataset válido com 1 raiz e 2 níveis", () => {
    const input = {
      generatedAt: "2025-01-01T00:00:00Z",
      source: "manual",
      people: [
        { id: "a", displayName: "Alice", managerId: null },
        { id: "b", displayName: "Bob", managerId: "a" },
        { id: "c", displayName: "Carol", managerId: "a" },
      ],
    };
    const { dataset, byId, warnings } = validateDataset(input);
    expect(warnings).toHaveLength(0);
    expect(dataset.people).toHaveLength(3);
    expect(byId.get("a")?.displayName).toBe("Alice");
    expect(byId.get("b")?.managerId).toBe("a");
    expect(byId.get("a")?.isActive).toBe(true);
  });

  it("normaliza isActive para true quando ausente", () => {
    const input = {
      generatedAt: "2025-01-01T00:00:00Z",
      source: "manual",
      people: [{ id: "x", displayName: "X" }],
    };
    const { byId } = validateDataset(input);
    expect(byId.get("x")?.isActive).toBe(true);
  });

  it("reporta warning para id duplicado e mantém só a primeira ocorrência no byId", () => {
    const input = {
      generatedAt: "2025-01-01T00:00:00Z",
      source: "manual",
      people: [
        { id: "dup", displayName: "First" },
        { id: "dup", displayName: "Second" },
      ],
    };
    const { dataset, byId, warnings } = validateDataset(input);
    expect(warnings).toHaveLength(1);
    expect(warnings[0].code).toBe("DUPLICATE_ID");
    expect(warnings[0].meta).toMatchObject({ id: "dup" });
    expect(dataset.people).toHaveLength(1);
    expect(byId.get("dup")?.displayName).toBe("First");
  });

  it("lança se input for inválido (Zod)", () => {
    expect(() => validateDataset(null)).toThrow();
    expect(() => validateDataset({})).toThrow();
    expect(() =>
      validateDataset({
        generatedAt: "2025-01-01",
        source: "x",
        people: [{ id: "", displayName: "Y" }],
      })
    ).toThrow();
  });
});
