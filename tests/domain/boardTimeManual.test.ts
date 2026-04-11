import { describe, expect, it } from "vitest";
import { parseSnapshot } from "../../src/domain/snapshot.js";
import { loadOrgFromSnapshot } from "../../src/domain/pipeline/loadOrgFromSnapshot.js";
import { groupByLanes } from "../../src/org/levels/groupByLanes.js";
import {
  buildTeamTransferMeta,
  composeBoardTimeManualView,
} from "../../src/lib/boardTimeManual.js";

const DEMO_RAW = {
  snapshotId: "demo",
  rootId: "ricardo",
  peopleById: {
    ricardo: { id: "ricardo", displayName: "Ricardo", jobTitle: "Gerente", department: "BRQ" },
    bruno: { id: "bruno", displayName: "Bruno", jobTitle: "Coordenação", department: "Cloud/IA" },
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
};

describe("boardTimeManual", () => {
  it("composeBoardTimeManualView inclui coordenador promovido no destino", () => {
    const snapshot = parseSnapshot(DEMO_RAW);
    const org = loadOrgFromSnapshot(snapshot);
    const lanes = groupByLanes({
      roots: org.roots,
      childrenById: org.childrenById,
      byId: org.byId,
      collapsedIds: new Set(),
      visibleIds: null,
      presentationMode: false,
    });
    const view = composeBoardTimeManualView(lanes, org, {
      transfers: {},
      promotedToCoordinator: {
        gustavo: {
          wasPromotedToCoordinator: true,
          memberId: "gustavo",
          memberName: "Gustavo",
          fromLeaderId: "bruno",
          fromLeaderName: "Bruno",
          promotedAt: "",
          moveSource: "manual-board-promote-to-coordinator",
          originalRole: "member",
          newRole: "coordinator",
        },
      },
    });
    expect(view.coordenacaoDisplay).toContain("gustavo");
    expect(view.moveDestinationLeaderIds).toContain("gustavo");
    expect(view.timeByLeader.get("gustavo")).toEqual([]);
  });

  it("buildTeamTransferMeta same-leader", () => {
    const snapshot = parseSnapshot(DEMO_RAW);
    const org = loadOrgFromSnapshot(snapshot);
    const lanes = groupByLanes({
      roots: org.roots,
      childrenById: org.childrenById,
      byId: org.byId,
      collapsedIds: new Set(),
      visibleIds: null,
      presentationMode: false,
    });
    const r = buildTeamTransferMeta({
      memberId: "caio",
      toLeaderId: "bruno",
      orgModel: org,
      baseLanes: lanes,
      previousByMember: null,
      promotedToCoordinator: {},
    });
    expect(r.ok).toBe(false);
    if (r.ok === false) expect(r.reason).toBe("same-leader");
  });
});
