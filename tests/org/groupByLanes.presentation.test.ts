import { describe, it, expect } from "vitest";
import {
  groupByLanes,
  shouldShowGestaoTier,
} from "../../src/org/levels/groupByLanes.js";
import type { OrgPerson } from "../../src/domain/org/types.js";

function peopleMap(ids: string[]): Map<string, OrgPerson> {
  const m = new Map<string, OrgPerson>();
  for (const id of ids) {
    m.set(id, { id, displayName: id });
  }
  return m;
}

describe("shouldShowGestaoTier", () => {
  it("retorna false quando não há cadeia root → líder → líder", () => {
    const m = new Map<string, string[]>([
      ["root", ["c"]],
      ["c", ["m1", "m2"]],
    ]);
    expect(shouldShowGestaoTier({ rootId: "root", directReportsById: m })).toBe(
      false
    );
  });

  it("retorna true quando existe subordinado do direto que também lidera", () => {
    const m = new Map<string, string[]>([
      ["root", ["g"]],
      ["g", ["co"]],
      ["co", ["m1"]],
    ]);
    expect(shouldShowGestaoTier({ rootId: "root", directReportsById: m })).toBe(
      true
    );
  });
});

describe("groupByLanes presentationMode", () => {
  const collapsed = new Set<string>();

  it("A: 2 níveis — sem GESTÃO; COORDENAÇÃO reúne líderes diretos do root", () => {
    const roots = ["r"];
    const childrenById = new Map<string, string[]>([
      ["r", ["c"]],
      ["c", ["m1", "m2"]],
    ]);
    const byId = peopleMap(["r", "c", "m1", "m2"]);
    const base = {
      roots,
      childrenById,
      byId,
      collapsedIds: collapsed,
    };

    const normal = groupByLanes({ ...base, presentationMode: false });
    expect(normal.gestao).toEqual([]);
    expect(normal.coordenacao).toEqual(["c"]);
    expect(normal.rootRoleKind).toBe("manager");

    const pres = groupByLanes({ ...base, presentationMode: true });
    expect(pres.gestao).toEqual([]);
    expect(pres.coordenacao).toEqual(["c"]);
    expect(pres.rootRoleKind).toBe("manager");
  });

  it("B: 3 níveis — GESTÃO + COORDENAÇÃO com coord abaixo do gestor", () => {
    const roots = ["r"];
    const childrenById = new Map<string, string[]>([
      ["r", ["g"]],
      ["g", ["co"]],
      ["co", ["m1", "m2"]],
    ]);
    const byId = peopleMap(["r", "g", "co", "m1", "m2"]);
    const base = {
      roots,
      childrenById,
      byId,
      collapsedIds: collapsed,
    };

    const pres = groupByLanes({ ...base, presentationMode: true });
    expect(pres.gestao).toEqual(["g"]);
    expect(pres.coordenacao).toEqual(["co"]);
    expect(pres.rootRoleKind).toBe("manager");
    expect(pres.leaderOrder.length).toBeGreaterThan(0);
  });

  it("C: misto — gestor direto + coord direto; COORDENAÇÃO inclui coord sob gestor", () => {
    const roots = ["r"];
    const childrenById = new Map<string, string[]>([
      ["r", ["g", "d"]],
      ["g", ["co"]],
      ["co", ["m1"]],
      ["d", ["m2"]],
    ]);
    const byId = peopleMap(["r", "g", "d", "co", "m1", "m2"]);
    const base = {
      roots,
      childrenById,
      byId,
      collapsedIds: collapsed,
    };

    const pres = groupByLanes({ ...base, presentationMode: true });
    expect(pres.gestao).toEqual(["g"]);
    expect(pres.coordenacao).toContain("d");
    expect(pres.coordenacao).toContain("co");
    expect(pres.coordenacao.length).toBe(2);
    expect(pres.rootRoleKind).toBe("manager");
  });

  it("rootRoleKind coordinator quando root só lidera members", () => {
    const roots = ["coord"];
    const childrenById = new Map<string, string[]>([
      ["coord", ["m1", "m2"]],
    ]);
    const byId = peopleMap(["coord", "m1", "m2"]);
    const r = groupByLanes({
      roots,
      childrenById,
      byId,
      collapsedIds: collapsed,
      presentationMode: true,
    });
    expect(r.rootRoleKind).toBe("coordinator");
  });

  it("rootRoleKind leaf quando root não tem subordinados", () => {
    const roots = ["solo"];
    const childrenById = new Map<string, string[]>();
    const byId = peopleMap(["solo"]);
    const r = groupByLanes({
      roots,
      childrenById,
      byId,
      collapsedIds: collapsed,
      presentationMode: false,
    });
    expect(r.rootRoleKind).toBe("leaf");
  });
});
