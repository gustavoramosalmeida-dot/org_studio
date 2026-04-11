import { describe, it, expect } from "vitest";
import {
  buildTeamViewUrl,
  parseOrgStudioSearchParams,
  parseTeamViewOpenContext,
  resolveRootEmailForGraph,
} from "../../src/lib/urlSessionOverrides.js";

describe("parseOrgStudioSearchParams", () => {
  it("detecta overrides e rootEmail", () => {
    const r = parseOrgStudioSearchParams(
      "?rootEmail=a%40b.com&presentation=1&inspector=0&autoUpdate=1"
    );
    expect(r.hasOverrides).toBe(true);
    expect(r.rootEmail).toBe("a@b.com");
    expect(r.presentation).toBe(true);
    expect(r.inspector).toBe(false);
    expect(r.autoUpdate).toBe(true);
  });

  it("string vazia não tem overrides", () => {
    const r = parseOrgStudioSearchParams("");
    expect(r.hasOverrides).toBe(false);
    expect(r.autoUpdate).toBe(false);
  });
});

describe("resolveRootEmailForGraph", () => {
  it("prefere userPrincipalName a mail e email legado", () => {
    expect(
      resolveRootEmailForGraph({
        id: "x",
        displayName: "X",
        userPrincipalName: "upn@tenant.com",
        mail: "alias@brq.com",
        email: "legacy@old.com",
      })
    ).toBe("upn@tenant.com");
  });

  it("usa email válido quando UPN ausente", () => {
    expect(
      resolveRootEmailForGraph({
        id: "x",
        displayName: "X",
        email: "u@company.com",
      })
    ).toBe("u@company.com");
  });

  it("retorna null sem identidade utilizável", () => {
    expect(resolveRootEmailForGraph({ id: "x", displayName: "X" })).toBeNull();
  });
});

describe("buildTeamViewUrl / parseTeamViewOpenContext", () => {
  it("buildTeamViewUrl adiciona query só quando necessário", () => {
    expect(buildTeamViewUrl("abc")).toMatch(/\/team-view\/abc$/);
    expect(buildTeamViewUrl("a b")).toContain(encodeURIComponent("a b"));
    const u = buildTeamViewUrl("x", { presentation: true, fullscreen: true });
    expect(u).toContain("presentation=1");
    expect(u).toContain("fullscreen=1");
  });

  it("parseTeamViewOpenContext lê presentation e fullscreen", () => {
    expect(parseTeamViewOpenContext("")).toEqual({
      presentation: false,
      fullscreen: false,
    });
    expect(parseTeamViewOpenContext("?presentation=1&fullscreen=1")).toEqual({
      presentation: true,
      fullscreen: true,
    });
  });
});
