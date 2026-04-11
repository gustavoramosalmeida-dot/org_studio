import { forwardRef, useMemo } from "react";
import type { LoadOrgFromSnapshotResult } from "../domain/pipeline/loadOrgFromSnapshot.js";
import { groupByLanes } from "../org/levels/groupByLanes.js";
import { PresentationPersonCard } from "../components/PresentationPersonCard.js";
import { getPhotoIdentityForExport } from "../lib/photoIdentity.js";
import type { OrgPerson } from "../domain/org/types.js";

const warnedMissingPptPhoto = new Set<string>();

function warnIfLeaderWithoutPhotoIdentity(
  nodeId: string,
  showPhoto: boolean,
  identity: string,
  person: OrgPerson | undefined
) {
  if (!showPhoto || identity) return;
  if (warnedMissingPptPhoto.has(nodeId)) return;
  warnedMissingPptPhoto.add(nodeId);
  console.warn(
    "[PPT export] Sem mail/UPN nem GUID em id para foto:",
    person?.displayName ?? nodeId,
    `(nodeId=${nodeId})`
  );
}

export type OrgPptExportVariant =
  | { kind: "manager_overview" }
  | { kind: "coordinator"; coordinatorId: string };

export type OrgPptExportRendererProps = {
  orgModel: LoadOrgFromSnapshotResult;
  variant: OrgPptExportVariant;
  /**
   * `all` (padrão): tenta foto para todos no export; falha → iniciais (`Avatar`).
   * `leaders-only`: só gerente/coordenadores com `<img>`; membros = iniciais (menos requisições).
   */
  exportPhotoMode?: "leaders-only" | "all";
  /** Incrementado no App após warmup em lote — Avatar relê cache. */
  pptPrefetchEpoch?: number;
};

/**
 * Stage offscreen + raiz neutra para `toPng` (ref deve apontar só para o inner — sem left:-10000 no nó clonado).
 */
export const OrgPptExportRenderer = forwardRef<HTMLDivElement, OrgPptExportRendererProps>(
  function OrgPptExportRenderer({ orgModel, variant, exportPhotoMode = "all", pptPrefetchEpoch = 0 }, ref) {
    /** `all` (padrão): membros do time também usam prefetch de foto; `leaders-only` força iniciais nos membros. */
    const memberShowPhoto = exportPhotoMode === "all";
    const lanes = useMemo(
      () =>
        groupByLanes({
          roots: orgModel.roots,
          childrenById: orgModel.childrenById,
          byId: orgModel.byId,
          collapsedIds: new Set(),
          visibleIds: null,
          presentationMode: true,
        }),
      [orgModel]
    );

    return (
      <div
        id="ppt-export-stage"
        style={{
          position: "fixed",
          left: -10000,
          top: 0,
          zIndex: -1,
          pointerEvents: "none",
        }}
      >
        <div
          id="ppt-export-root"
          ref={ref}
          className="text-brq-text box-border"
          style={{
            position: "relative",
            left: 0,
            top: 0,
            transform: "none",
            width: 1440,
            minHeight: 400,
            background: "#ffffff",
            padding: 24,
          }}
        >
          {variant.kind === "manager_overview" && (
            <div>
              <h2 className="text-lg font-semibold text-brq-text mb-1">Gerente e coordenadores</h2>
              <p className="text-xs text-gray-600 mb-4">Estrutura — sem colunas de time</p>

              {lanes.top.length > 0 && (
                <section className="mb-6">
                  <div className="text-xs font-medium text-gray-600 mb-2">Topo</div>
                  <div className="flex flex-wrap gap-3">
                    {lanes.top.map((id) => {
                      const p = orgModel.byId.get(id);
                      const photoId = getPhotoIdentityForExport(p, id);
                      warnIfLeaderWithoutPhotoIdentity(id, true, photoId, p);
                      return (
                        <PresentationPersonCard
                          key={id}
                          exportNodeId={id}
                          photoId={photoId}
                          name={p?.displayName ?? id}
                          jobTitle={p?.jobTitle}
                          department={p?.department}
                          avatarSize={64}
                          pptPrefetchEpoch={pptPrefetchEpoch}
                        />
                      );
                    })}
                  </div>
                </section>
              )}

              {lanes.gestao.length > 0 && (
                <section className="mb-6">
                  <div className="text-xs font-medium text-gray-600 mb-2">Gestão</div>
                  <div className="flex flex-wrap gap-3">
                    {lanes.gestao.map((id) => {
                      const p = orgModel.byId.get(id);
                      const photoId = getPhotoIdentityForExport(p, id);
                      warnIfLeaderWithoutPhotoIdentity(id, true, photoId, p);
                      return (
                        <PresentationPersonCard
                          key={id}
                          exportNodeId={id}
                          photoId={photoId}
                          name={p?.displayName ?? id}
                          jobTitle={p?.jobTitle}
                          department={p?.department}
                          pptPrefetchEpoch={pptPrefetchEpoch}
                        />
                      );
                    })}
                  </div>
                </section>
              )}

              <section>
                <div className="text-xs font-medium text-gray-600 mb-2">Coordenação</div>
                <div className="flex flex-wrap gap-3">
                  {lanes.coordenacao.length === 0 ? (
                    <span className="text-sm text-gray-500">—</span>
                  ) : (
                    lanes.coordenacao.map((id) => {
                      const p = orgModel.byId.get(id);
                      const photoId = getPhotoIdentityForExport(p, id);
                      warnIfLeaderWithoutPhotoIdentity(id, true, photoId, p);
                      return (
                        <PresentationPersonCard
                          key={id}
                          exportNodeId={id}
                          photoId={photoId}
                          name={p?.displayName ?? id}
                          jobTitle={p?.jobTitle}
                          department={p?.department}
                          pptPrefetchEpoch={pptPrefetchEpoch}
                        />
                      );
                    })
                  )}
                </div>
              </section>
            </div>
          )}

          {variant.kind === "coordinator" && (
            <div>
              {(() => {
                const coordId = variant.coordinatorId;
                const coord = orgModel.byId.get(coordId);
                const coordPhotoId = getPhotoIdentityForExport(coord, coordId);
                warnIfLeaderWithoutPhotoIdentity(coordId, true, coordPhotoId, coord);
                const memberIds = lanes.timeByLeader.get(coordId) ?? [];
                return (
                  <>
                    <h2 className="text-lg font-semibold text-brq-text mb-4">
                      Time — {coord?.displayName ?? coordId}
                    </h2>
                    <div className="mb-4">
                      <PresentationPersonCard
                        exportNodeId={coordId}
                        photoId={coordPhotoId}
                        name={coord?.displayName ?? coordId}
                        jobTitle={coord?.jobTitle}
                        department={coord?.department}
                        avatarSize={72}
                        pptPrefetchEpoch={pptPrefetchEpoch}
                      />
                    </div>
                    <div className="text-xs font-medium text-gray-600 mb-2">Membros do time</div>
                    <div className="flex flex-wrap gap-3">
                      {memberIds.length === 0 ? (
                        <span className="text-sm text-gray-500">Nenhum membro direto neste recorte.</span>
                      ) : (
                        memberIds.map((id) => {
                          const p = orgModel.byId.get(id);
                          const photoId = getPhotoIdentityForExport(p, id);
                          warnIfLeaderWithoutPhotoIdentity(id, memberShowPhoto, photoId, p);
                          return (
                            <PresentationPersonCard
                              key={id}
                              exportNodeId={id}
                              photoId={photoId}
                              name={p?.displayName ?? id}
                              jobTitle={p?.jobTitle}
                              department={p?.department}
                              showPhoto={memberShowPhoto}
                              pptPrefetchEpoch={pptPrefetchEpoch}
                            />
                          );
                        })
                      )}
                    </div>
                  </>
                );
              })()}
            </div>
          )}
        </div>
      </div>
    );
  }
);
