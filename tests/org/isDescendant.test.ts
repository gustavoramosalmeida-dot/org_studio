import { describe, it, expect } from "vitest";
import { isDescendant } from "../../src/lib/graphOps.js";

describe("isDescendant", () => {
  it("retorna true quando maybeChildId é o próprio parentId", () => {
    const childrenById = new Map<string, string[]>([["a", ["b"]]]);
    expect(isDescendant("a", "a", childrenById)).toBe(true);
  });

  it("retorna true quando maybeChildId é filho direto", () => {
    const childrenById = new Map<string, string[]>([["a", ["b"]]]);
    expect(isDescendant("a", "b", childrenById)).toBe(true);
  });

  it("retorna true quando maybeChildId é descendente transitivo", () => {
    const childrenById = new Map<string, string[]>([
      ["a", ["b"]],
      ["b", ["c"]],
      ["c", ["d"]],
    ]);
    expect(isDescendant("a", "d", childrenById)).toBe(true);
    expect(isDescendant("a", "c", childrenById)).toBe(true);
  });

  it("retorna false quando maybeChildId não é descendente", () => {
    const childrenById = new Map<string, string[]>([
      ["a", ["b"]],
      ["x", ["y"]],
    ]);
    expect(isDescendant("a", "x", childrenById)).toBe(false);
    expect(isDescendant("a", "y", childrenById)).toBe(false);
  });
});
