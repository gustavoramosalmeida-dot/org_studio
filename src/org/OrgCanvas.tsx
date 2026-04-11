import React, { useCallback, useMemo, useRef, useState, useEffect } from "react";
import type { LoadOrgFromSnapshotResult } from "../domain/pipeline/loadOrgFromSnapshot.js";
import { buildRoleKindById, getOrphanMemberIds } from "../domain/orgSelectors.js";
import { OrgCard } from "./components/OrgCard.js";
import { detectDropTarget } from "./dnd/detectDropTarget.js";
import { SwimlaneSection } from "./levels/SwimlaneSection.js";
import { groupByLanes } from "./levels/groupByLanes.js";

export type OrgCanvasProps = {
  orgModel: LoadOrgFromSnapshotResult;
  selectedId: string | null;
  onSelect: (id: string) => void;
  /** Clique em card da swimlane Coordenação: drill-down em nova aba (Graph). */
  onCoordinatorDrilldown?: (id: string) => void;
  collapsedIds: Set<string>;
  onToggleCollapse: (id: string) => void;
  matchIds: Set<string>;
  focusVisibleIds?: Set<string> | null;
  focusLayoutRoot?: string | null;
  onReparent: (draggedId: string, newManagerId: string) => void;
  draggingId?: string | null;
  onDraggingIdChange?: (id: string | null) => void;
  presentationMode?: boolean;
  containerRef?: React.Ref<HTMLDivElement> | null;
};

function setRef<T>(ref: React.Ref<T> | null | undefined, el: T | null) {
  if (!ref) return;
  if (typeof ref === "function") ref(el);
  else (ref as React.MutableRefObject<T | null>).current = el;
}

function OrgCanvasInner(props: OrgCanvasProps) {
  const {
    orgModel,
    selectedId,
    onSelect,
    onCoordinatorDrilldown,
    collapsedIds,
    onToggleCollapse,
    matchIds,
    focusVisibleIds,
    focusLayoutRoot,
    onReparent,
    onDraggingIdChange,
    containerRef,
  } = props;

  const internalRef = useRef<HTMLDivElement>(null);
  const nodeRefs = useRef(new Map<string, HTMLElement>());
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const dragOffsetRef = useRef({ x: 0, y: 0 });
  const [ghostPos, setGhostPos] = useState<{ x: number; y: number } | null>(null);
  const [dropTargetId, setDropTargetId] = useState<string | null>(null);

  const registerNodeEl = useCallback((id: string, el: HTMLElement | null) => {
    if (el) nodeRefs.current.set(id, el);
    else nodeRefs.current.delete(id);
  }, []);

  const presentationMode = props.presentationMode ?? false;

  const lanesInput = useMemo(
    () => ({
      roots: orgModel.roots,
      childrenById: orgModel.childrenById,
      byId: orgModel.byId,
      collapsedIds,
      visibleIds: focusVisibleIds ?? null,
      presentationMode,
    }),
    [orgModel, collapsedIds, focusVisibleIds, focusLayoutRoot, presentationMode]
  );

  const lanes = useMemo(() => groupByLanes(lanesInput), [lanesInput]);

  const topSwimlaneTitle = useMemo(() => {
    if (!presentationMode) return "Topo";
    switch (lanes.rootRoleKind) {
      case "manager":
        return "Gerente";
      case "coordinator":
        return "Coordenador";
      default:
        return "Colaborador";
    }
  }, [presentationMode, lanes.rootRoleKind]);

  /** Classificação por papel (manager/coordinator/member) para órfãos e exibição. */
  const roleById = useMemo(
    () =>
      buildRoleKindById(
        Object.fromEntries(orgModel.byId),
        orgModel.childrenById
      ),
    [orgModel.byId, orgModel.childrenById]
  );

  /** GESTÃO e COORDENAÇÃO vêm do groupByLanes (role-based). TIME usa timeByLeader/leaderOrder. */
  const gestaoManagers = lanes.gestao;
  const coordenacaoIds = lanes.coordenacao;
  const leadersForTime = lanes.leaderOrder;
  const directMemberIdsByLeader = lanes.timeByLeader;

  /** Todos os ids visíveis no recorte (topo + gestão + coordenação + time por líder). */
  const allVisibleIds = useMemo(
    () =>
      new Set([
        ...lanes.top,
        ...lanes.gestao,
        ...lanes.coordenacao,
        ...lanes.leaderOrder.flatMap(
          (l) => lanes.timeByLeader.get(l) ?? []
        ),
      ]),
    [lanes]
  );

  /** Members do recorte que não são subordinados diretos de nenhum líder exibido (órfãos). */
  const orphanMembers = useMemo(() => {
    const membersCovered = new Set(
      lanes.leaderOrder.flatMap((l) => lanes.timeByLeader.get(l) ?? [])
    );
    return getOrphanMemberIds(allVisibleIds, roleById, membersCovered);
  }, [allVisibleIds, roleById, lanes.leaderOrder, lanes.timeByLeader]);

  const orderedIds = useMemo(
    () => [
      ...lanes.top,
      ...gestaoManagers,
      ...coordenacaoIds,
      ...orphanMembers,
      ...lanes.leaderOrder.flatMap(
        (leaderId) => lanes.timeByLeader.get(leaderId) ?? []
      ),
    ],
    [
      lanes.top,
      lanes.gestao,
      lanes.coordenacao,
      lanes.leaderOrder,
      lanes.timeByLeader,
      orphanMembers,
    ]
  );

  const handleCardPointerDown = useCallback(
    (id: string, e: React.PointerEvent) => {
      if (e.button !== 0) return;
      const el = nodeRefs.current.get(id);
      if (!el) return;
      const rect = el.getBoundingClientRect();
      dragOffsetRef.current = {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      };
      setDraggingId(id);
      setDropTargetId(null);
      onDraggingIdChange?.(id);
      setGhostPos({ x: e.clientX, y: e.clientY });
      (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    },
    [onDraggingIdChange]
  );

  useEffect(() => {
    if (!draggingId) return;
    const onMove = (e: PointerEvent) => {
      setGhostPos({ x: e.clientX, y: e.clientY });
      const targetId = detectDropTarget(
        e.clientX,
        e.clientY,
        orderedIds,
        nodeRefs.current,
        draggingId
      );
      setDropTargetId(targetId);
    };
    const onUp = (e: PointerEvent) => {
      const targetId = detectDropTarget(
        e.clientX,
        e.clientY,
        orderedIds,
        nodeRefs.current,
        draggingId
      );
      if (targetId) {
        window.setTimeout(() => onReparent(draggingId, targetId), 0);
      }
      setDraggingId(null);
      setGhostPos(null);
      setDropTargetId(null);
      onDraggingIdChange?.(null);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [draggingId, orderedIds, onReparent, onDraggingIdChange]);

  const renderCard = useCallback(
    (id: string, options?: { avatarSize?: number; coordinatorDrilldown?: boolean }) => {
      const person = orgModel.byId.get(id);
      const hasChildren = (orgModel.childrenById.get(id)?.length ?? 0) > 0;
      const isCollapsed = collapsedIds.has(id);
      const selectHandler =
        options?.coordinatorDrilldown && onCoordinatorDrilldown
          ? (nid: string) => {
              onCoordinatorDrilldown(nid);
              onSelect(nid);
            }
          : onSelect;
      return (
        <OrgCard
          key={id}
          id={id}
          person={person}
          selected={selectedId === id}
          matched={matchIds.has(id)}
          collapsed={isCollapsed}
          hasChildren={hasChildren}
          onToggleCollapse={onToggleCollapse}
          onSelect={selectHandler}
          registerNodeEl={registerNodeEl}
          draggable={true}
          onPointerDown={handleCardPointerDown}
          dropTarget={dropTargetId === id}
          avatarSize={options?.avatarSize}
        />
      );
    },
    [
      orgModel,
      collapsedIds,
      selectedId,
      matchIds,
      onToggleCollapse,
      onSelect,
      onCoordinatorDrilldown,
      registerNodeEl,
      handleCardPointerDown,
      dropTargetId,
    ]
  );

  return (
    <div
      ref={(el) => {
        internalRef.current = el;
        setRef(containerRef, el);
      }}
      className="relative w-full h-full overflow-auto bg-brq-bg"
    >
      <div
        className={`flex flex-col p-4 md:p-6 lg:p-8 ${presentationMode ? "gap-8" : "gap-6"}`}
      >
        {/* TOPO / título por papel do root em apresentação */}
        <SwimlaneSection
          title={topSwimlaneTitle}
          subtitle={`${lanes.top.length} ${lanes.top.length === 1 ? "pessoa" : "pessoas"}`}
          presentationMode={presentationMode}
        >
          <div className="flex flex-wrap gap-3">
            {lanes.top.map((id) => renderCard(id, { avatarSize: 64 }))}
          </div>
        </SwimlaneSection>

        {/* GESTÃO: em apresentação só aparece se houver tier (lanes.gestao não vazio) */}
        {(!presentationMode || gestaoManagers.length > 0) && (
          <SwimlaneSection
            title="Gestão"
            subtitle={`${gestaoManagers.length} ${gestaoManagers.length === 1 ? "pessoa" : "pessoas"}`}
            presentationMode={presentationMode}
          >
            <div className="flex flex-wrap gap-3">
              {gestaoManagers.map((id) => renderCard(id, { avatarSize: 64 }))}
            </div>
          </SwimlaneSection>
        )}

        {/* COORDENAÇÃO: role coordinator (subordinados todos members) */}
        <SwimlaneSection
          title="Coordenação"
          subtitle={`${coordenacaoIds.length} ${coordenacaoIds.length === 1 ? "pessoa" : "pessoas"}`}
          presentationMode={presentationMode}
        >
          <div className="flex flex-wrap gap-3">
            {coordenacaoIds.map((id) =>
              renderCard(id, { avatarSize: 64, coordinatorDrilldown: true })
            )}
          </div>
        </SwimlaneSection>

        {/* SEM LÍDER: members do recorte que não são subordinados diretos de nenhum líder exibido */}
        {orphanMembers.length > 0 && (
          <SwimlaneSection
            title="Sem líder (dados incompletos)"
            subtitle={`${orphanMembers.length} ${orphanMembers.length === 1 ? "pessoa" : "pessoas"}`}
            presentationMode={presentationMode}
          >
            <p className="mb-3 text-sm text-gray-600">
              Essas pessoas não estão vinculadas como subordinado direto de nenhum líder do recorte atual.
            </p>
            <div className="flex flex-wrap gap-3">
              {orphanMembers.map((id) => renderCard(id, { avatarSize: 48 }))}
            </div>
          </SwimlaneSection>
        )}

        {/* TIME: coluna por líder (manager ou coordinator) que tem pelo menos 1 member direto; lista só members diretos */}
        <SwimlaneSection
          title="Time"
          subtitle={`${leadersForTime.reduce(
            (acc, lid) => acc + (directMemberIdsByLeader.get(lid)?.length ?? 0),
            0
          )} pessoas`}
          presentationMode={presentationMode}
        >
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {leadersForTime.map((leaderId) => {
              const memberIds = directMemberIdsByLeader.get(leaderId) ?? [];
              if (memberIds.length === 0) return null;
              const leaderPerson = orgModel.byId.get(leaderId);
              const leaderName = leaderPerson?.displayName ?? leaderId;
              const leaderJob = leaderPerson?.jobTitle ?? "";
              const isLeaderCollapsed = collapsedIds.has(leaderId);
              return (
                <div
                  key={leaderId}
                  className="min-w-0 rounded-2xl border border-brq-border bg-brq-card px-3 py-3 shadow-sm"
                >
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-brq-text">
                        {leaderName}
                      </div>
                      {leaderJob && (
                        <div className="text-xs text-gray-500">{leaderJob}</div>
                      )}
                    </div>
                    <span className="shrink-0 rounded-full bg-brq-blue/10 px-2 py-0.5 text-xs font-medium text-brq-blue">
                      {memberIds.length} {memberIds.length === 1 ? "pessoa" : "pessoas"}
                    </span>
                  </div>
                  {!isLeaderCollapsed && (
                    <div className="space-y-2">
                      {memberIds.map((id) => renderCard(id))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </SwimlaneSection>
      </div>

      {draggingId && ghostPos && (
        <div
          className="fixed pointer-events-none z-50 opacity-90"
          style={{
            left: ghostPos.x - dragOffsetRef.current.x,
            top: ghostPos.y - dragOffsetRef.current.y,
          }}
        >
          <OrgCard
            id={draggingId}
            person={orgModel.byId.get(draggingId)}
            selected={false}
            matched={false}
            collapsed={false}
            hasChildren={(orgModel.childrenById.get(draggingId)?.length ?? 0) > 0}
            onToggleCollapse={() => {}}
            onSelect={() => {}}
            registerNodeEl={() => {}}
          />
        </div>
      )}
    </div>
  );
}

export const OrgCanvas = React.forwardRef<HTMLDivElement, Omit<OrgCanvasProps, "containerRef">>(
  function OrgCanvas(props, ref) {
    return <OrgCanvasInner {...props} containerRef={ref} />;
  }
);
