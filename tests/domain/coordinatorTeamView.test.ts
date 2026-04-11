import { describe, expect, it } from "vitest";
import { loadOrgFromSnapshot } from "../../src/domain/pipeline/loadOrgFromSnapshot.js";
import { resolveCoordinatorTeamView } from "../../src/domain/coordinatorTeamView.js";

const DEMO_SNAPSHOT = {
  snapshotId: "demo",
  rootId: "ricardo",
  peopleById: {
    ricardo: {
      id: "ricardo",
      displayName: "Ricardo",
      jobTitle: "Gerente",
      department: "BRQ",
    },
    bruno: {
      id: "bruno",
      displayName: "Bruno",
      jobTitle: "Coordenação",
      department: "Cloud/IA",
    },
    caio: { id: "caio", displayName: "Caio", jobTitle: "Dev", department: "Cloud/IA" },
    gustavo: { id: "gustavo", displayName: "Gustavo", jobTitle: "DevOps", department: "Cloud/IA" },
    lucas: { id: "lucas", displayName: "Lucas", jobTitle: "Dev", department: "Cloud/IA" },
  },
  baselineManagerById: {
    ricardo: null,
    bruno: "ricardo",
    caio: "bruno",
    gustavo: "bruno",
    lucas: "bruno",
  },
} as const;

describe("resolveCoordinatorTeamView", () => {
  it("alinha ao PPT: coordenador Bruno + membros diretos ordenados", () => {
    const orgModel = loadOrgFromSnapshot(DEMO_SNAPSHOT);
    const v = resolveCoordinatorTeamView(orgModel, "bruno");
    expect(v.kind).toBe("ready");
    if (v.kind !== "ready") return;
    expect(v.pageTitle).toBe("Time — Bruno");
    expect(v.memberIds).toEqual(["caio", "gustavo", "lucas"]);
  });

  it("rejeita id que não é coordenador na lane", () => {
    const orgModel = loadOrgFromSnapshot(DEMO_SNAPSHOT);
    expect(resolveCoordinatorTeamView(orgModel, "ricardo").kind).toBe("not_found");
    expect(resolveCoordinatorTeamView(orgModel, "nope").kind).toBe("not_found");
  });
});
