import type { Snapshot } from "../domain/snapshot.js";
import type { LoadOrgFromSnapshotResult } from "../domain/pipeline/loadOrgFromSnapshot.js";
import { lanesForCoordinatorPresentation } from "../domain/coordinatorTeamView.js";
import { getPhotoIdentityForExport } from "../lib/photoIdentity.js";

export type PptV2PagePlan =
  | {
      kind: "manager_overview";
      title: string;
      subtitle: string;
      meta: string;
      /** Identidades Graph (UPN/mail/GUID) para warmup de fotos antes do toPng. */
      photoIdentities: string[];
    }
  | {
      kind: "coordinator";
      title: string;
      subtitle: string;
      meta: string;
      coordinatorId: string;
      coordinatorName: string;
      photoIdentities: string[];
    };

function collectPhotoIdentities(
  orgModel: LoadOrgFromSnapshotResult,
  nodeIds: string[]
): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const nid of nodeIds) {
    const p = orgModel.byId.get(nid);
    const id = getPhotoIdentityForExport(p, nid).trim();
    if (id && !seen.has(id)) {
      seen.add(id);
      out.push(id);
    }
  }
  return out;
}

/**
 * Plano de slides v2: visão gerente+coordenadores e um slide por coordenador (time).
 * Metas: visão geral inclui contagem de coordenadores; slide de time inclui Root + Time + Pessoas (total) + Snapshot.
 */
export function buildPptV2PagePlans(
  orgModel: LoadOrgFromSnapshotResult,
  snapshot: Snapshot,
  base: { title: string; subtitle: string },
  opts?: { exportPhotoMode?: "leaders-only" | "all" }
): PptV2PagePlan[] {
  const exportPhotoMode = opts?.exportPhotoMode ?? "all";

  const lanes = lanesForCoordinatorPresentation(orgModel);

  const rootPerson = snapshot.peopleById[snapshot.rootId];
  const rootName = rootPerson?.displayName ?? "";
  const rootEmail = rootPerson?.userPrincipalName ?? rootPerson?.mail ?? "";
  const rootLine =
    rootEmail || rootName ? `Root: ${rootName || rootEmail}` : "";

  const peopleCount = Object.keys(snapshot.peopleById).length;
  const edgesCount = Object.values(snapshot.baselineManagerById).filter(Boolean).length;
  const coordCount = lanes.coordenacao.length;

  const overviewMeta = [
    rootLine,
    `Coordenadores: ${coordCount}`,
    `Pessoas: ${peopleCount}`,
    `Relações: ${edgesCount}`,
    snapshot.snapshotId && `Snapshot: ${snapshot.snapshotId}`,
  ]
    .filter(Boolean)
    .join("  •  ");

  const overviewNodeIds = [...lanes.top, ...lanes.gestao, ...lanes.coordenacao];
  const overviewPhotoIds = collectPhotoIdentities(orgModel, overviewNodeIds);

  const overview: PptV2PagePlan = {
    kind: "manager_overview",
    title: base.title,
    subtitle: base.subtitle,
    meta: overviewMeta,
    photoIdentities: overviewPhotoIds,
  };

  const coordSlides: PptV2PagePlan[] = lanes.coordenacao.map((coordId) => {
    const p = orgModel.byId.get(coordId);
    const members = lanes.timeByLeader.get(coordId) ?? [];
    const name = p?.displayName ?? coordId;
    const meta = [
      `Root: ${name}`,
      `Time: ${members.length} pessoa(s)`,
      `Pessoas: ${peopleCount}`,
      snapshot.snapshotId && `Snapshot: ${snapshot.snapshotId}`,
    ]
      .filter(Boolean)
      .join("  •  ");

    const nodeIdsForPhotos =
      exportPhotoMode === "leaders-only" ? [coordId] : [coordId, ...members];
    const photoIdentities = collectPhotoIdentities(orgModel, nodeIdsForPhotos);

    return {
      kind: "coordinator" as const,
      title: `Time — ${name}`,
      subtitle: base.subtitle,
      meta,
      coordinatorId: coordId,
      coordinatorName: name,
      photoIdentities,
    };
  });

  return [overview, ...coordSlides];
}
