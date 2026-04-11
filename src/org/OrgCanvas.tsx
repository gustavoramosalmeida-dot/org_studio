import React, { useCallback, useMemo, useRef, useState, useEffect } from "react";
import type { LoadOrgFromSnapshotResult } from "../domain/pipeline/loadOrgFromSnapshot.js";
import type { BoardTimeManualState } from "../lib/boardTimeManual.js";
import {
  composeBoardTimeManualView,
  getEffectiveTimeLeaderForMember,
  parseTimeLeaderDropId,
  timeLeaderDropId,
} from "../lib/boardTimeManual.js";
import { buildRoleKindById, getOrphanMemberIds } from "../domain/orgSelectors.js";
import { OrgCard } from "./components/OrgCard.js";
import type { TimeMemberMenuProps } from "./components/OrgCard.js";
import { detectDropTarget } from "./dnd/detectDropTarget.js";
import { SwimlaneSection } from "./levels/SwimlaneSection.js";
import { groupByLanes } from "./levels/groupByLanes.js";

export type OrgCanvasProps = {
  orgModel: LoadOrgFromSnapshotResult;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onCoordinatorDrilldown?: (id: string) => void;
  collapsedIds: Set<string>;
  onToggleCollapse: (id: string) => void;
  matchIds: Set<string>;
  focusVisibleIds?: Set<string> | null;
  focusLayoutRoot?: string | null;
  onReparent: (draggedId: string, newManagerId: string) => void;
  boardTimeManual?: BoardTimeManualState;
  onTimeManualMoveTo?: (memberId: string, toLeaderId: string) => void;
  onTimeManualPromoteCoordinator?: (memberId: string) => void;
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
    boardTimeManual = { transfers: {}, promotedToCoordinator: {} },
    onTimeManualMoveTo,
    onTimeManualPromoteCoordinator,
    onDraggingIdChange,
    containerRef,
  } = props;

  const internalRef = useRef<HTMLDivElement>(null);
  const nodeRefs = useRef(new Map<string, HTMLElement>());
  const dragKindRef = useRef<"team" | "graph">("graph");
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

  const baseLanes = useMemo(() => groupByLanes(lanesInput), [lanesInput]);

  const composed = useMemo(
    () => composeBoardTimeManualView(baseLanes, orgModel, boardTimeManual),
    [baseLanes, orgModel, boardTimeManual]
  );

  const topSwimlaneTitle = useMemo(() => {
    if (!presentationMode) return "Topo";
    switch (baseLanes.rootRoleKind) {
      case "manager":
        return "Gerente";
      case "coordinator":
        return "Coordenador";
      default:
        return "Colaborador";
    }
  }, [presentationMode, baseLanes.rootRoleKind]);

  const roleById = useMemo(
    () =>
      buildRoleKindById(
        Object.fromEntries(orgModel.byId),
        orgModel.childrenById
      ),
    [orgModel.byId, orgModel.childrenById]
  );

  const gestaoManagers = composed.gestao;
  const coordenacaoDisplay = composed.coordenacaoDisplay;
  const leadersForTime = composed.leaderOrder;
  const directMemberIdsByLeader = composed.timeByLeader;

  const allVisibleIds = useMemo(
    () =>
      new Set([
        ...baseLanes.top,
        ...baseLanes.gestao,
        ...baseLanes.coordenacao,
        ...baseLanes.leaderOrder.flatMap(
          (l) => baseLanes.timeByLeader.get(l) ?? []
        ),
      ]),
    [baseLanes]
  );

  const orphanMembers = useMemo(() => {
    const membersCovered = new Set(
      composed.leaderOrder.flatMap(
        (l) => composed.timeByLeader.get(l) ?? []
      )
    );
    const raw = getOrphanMemberIds(allVisibleIds, roleById, membersCovered);
    const promoted = new Set(Object.keys(boardTimeManual.promotedToCoordinator));
    return raw.filter((id) => !promoted.has(id));
  }, [
    allVisibleIds,
    roleById,
    composed.leaderOrder,
    composed.timeByLeader,
    boardTimeManual.promotedToCoordinator,
  ]);

  /** DnD do grafo (fora do TIME integrante). */
  const graphOrderedIds = useMemo(
    () => [
      ...composed.top,
      ...gestaoManagers,
      ...coordenacaoDisplay,
      ...orphanMembers,
    ],
    [composed.top, gestaoManagers, coordenacaoDisplay, orphanMembers]
  );

  /** Só ids sintéticos do card master TIME — bounding box = coluna inteira. */
  const teamDropOrderedIds = useMemo(
    () => leadersForTime.map(timeLeaderDropId),
    [leadersForTime]
  );

  const handleCardPointerDown = useCallback(
    (id: string, e: React.PointerEvent) => {
      if (e.button !== 0) return;
      const el = nodeRefs.current.get(id);
      if (!el) return;
      const isTeamMember =
        roleById[id] === "member" &&
        getEffectiveTimeLeaderForMember(composed.timeByLeader, id) != null;
      dragKindRef.current = isTeamMember ? "team" : "graph";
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
    [onDraggingIdChange, roleById, composed.timeByLeader]
  );

  useEffect(() => {
    if (!draggingId) return;
    const kind = dragKindRef.current;
    const onMove = (e: PointerEvent) => {
      setGhostPos({ x: e.clientX, y: e.clientY });
      const ids = kind === "team" ? teamDropOrderedIds : graphOrderedIds;
      const targetId = detectDropTarget(
        e.clientX,
        e.clientY,
        ids,
        nodeRefs.current,
        draggingId
      );
      setDropTargetId(targetId);
    };
    const onUp = (e: PointerEvent) => {
      const ids = kind === "team" ? teamDropOrderedIds : graphOrderedIds;
      const targetId = detectDropTarget(
        e.clientX,
        e.clientY,
        ids,
        nodeRefs.current,
        draggingId
      );
      if (kind === "team" && onTimeManualMoveTo) {
        const leaderId = targetId ? parseTimeLeaderDropId(targetId) : null;
        if (leaderId) {
          window.setTimeout(() => onTimeManualMoveTo(draggingId, leaderId), 0);
        }
      } else if (kind === "graph" && targetId) {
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
  }, [
    draggingId,
    graphOrderedIds,
    teamDropOrderedIds,
    onReparent,
    onTimeManualMoveTo,
    onDraggingIdChange,
  ]);

  const buildTimeMenu = useCallback(
    (memberId: string): TimeMemberMenuProps | undefined => {
      if (!onTimeManualMoveTo || !onTimeManualPromoteCoordinator) return undefined;
      const currentLeaderId =
        getEffectiveTimeLeaderForMember(composed.timeByLeader, memberId) ?? "";
      const moveTargets = composed.moveDestinationLeaderIds
        .filter((lid) => lid !== currentLeaderId)
        .map((lid) => ({
          id: lid,
          name: orgModel.byId.get(lid)?.displayName ?? lid,
        }))
        .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
      return {
        moveTargets,
        currentLeaderId,
        onMoveTo: (toLeaderId: string) => onTimeManualMoveTo(memberId, toLeaderId),
        onBecomeCoordinator: () => onTimeManualPromoteCoordinator(memberId),
        transferHighlight: Boolean(boardTimeManual.transfers[memberId]?.wasTransferred),
      };
    },
    [
      onTimeManualMoveTo,
      onTimeManualPromoteCoordinator,
      composed.timeByLeader,
      composed.moveDestinationLeaderIds,
      orgModel.byId,
      boardTimeManual.transfers,
    ]
  );

  const renderCard = useCallback(
    (
      id: string,
      options?: {
        avatarSize?: number;
        coordinatorDrilldown?: boolean;
        draggable?: boolean;
        transferHighlight?: boolean;
        coordinatorPromotedHighlight?: boolean;
        timeMemberMenu?: TimeMemberMenuProps;
      }
    ) => {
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
      const draggable = options?.draggable !== false;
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
          draggable={draggable}
          onPointerDown={draggable ? handleCardPointerDown : undefined}
          dropTarget={dropTargetId === id}
          transferHighlight={options?.transferHighlight ?? false}
          coordinatorPromotedHighlight={options?.coordinatorPromotedHighlight ?? false}
          timeMemberMenu={options?.timeMemberMenu}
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
        <SwimlaneSection
          title={topSwimlaneTitle}
          subtitle={`${composed.top.length} ${composed.top.length === 1 ? "pessoa" : "pessoas"}`}
          presentationMode={presentationMode}
        >
          <div className="flex flex-wrap gap-3">
            {composed.top.map((cid) => renderCard(cid, { avatarSize: 64 }))}
          </div>
        </SwimlaneSection>

        {(!presentationMode || gestaoManagers.length > 0) && (
          <SwimlaneSection
            title="Gestão"
            subtitle={`${gestaoManagers.length} ${gestaoManagers.length === 1 ? "pessoa" : "pessoas"}`}
            presentationMode={presentationMode}
          >
            <div className="flex flex-wrap gap-3">
              {gestaoManagers.map((cid) => renderCard(cid, { avatarSize: 64 }))}
            </div>
          </SwimlaneSection>
        )}

        <SwimlaneSection
          title="Coordenação"
          subtitle={`${coordenacaoDisplay.length} ${coordenacaoDisplay.length === 1 ? "pessoa" : "pessoas"}`}
          presentationMode={presentationMode}
        >
          <div className="flex flex-wrap gap-3">
            {coordenacaoDisplay.map((cid) =>
              renderCard(cid, {
                avatarSize: 64,
                coordinatorDrilldown: true,
                coordinatorPromotedHighlight: Boolean(
                  boardTimeManual.promotedToCoordinator[cid]?.wasPromotedToCoordinator
                ),
              })
            )}
          </div>
        </SwimlaneSection>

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
              {orphanMembers.map((cid) => renderCard(cid, { avatarSize: 48 }))}
            </div>
          </SwimlaneSection>
        )}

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
              const isEmptyManual =
                memberIds.length === 0 && boardTimeManual.promotedToCoordinator[leaderId];
              if (memberIds.length === 0 && !isEmptyManual) return null;
              const leaderPerson = orgModel.byId.get(leaderId);
              const leaderName = leaderPerson?.displayName ?? leaderId;
              const leaderJob = leaderPerson?.jobTitle ?? "";
              const isLeaderCollapsed = collapsedIds.has(leaderId);
              const headerPromoted = Boolean(
                boardTimeManual.promotedToCoordinator[leaderId]?.wasPromotedToCoordinator
              );
              const masterDropId = timeLeaderDropId(leaderId);
              const masterDropActive = dropTargetId === masterDropId;
              return (
                <div
                  key={leaderId}
                  ref={(el) => registerNodeEl(masterDropId, el)}
                  className={`flex min-h-[140px] min-w-0 flex-col rounded-2xl border px-3 py-3 shadow-sm transition-[box-shadow,background-color,border-color] ${
                    masterDropActive
                      ? "z-10 border-emerald-500/70 bg-emerald-50/70 ring-2 ring-emerald-500/50 shadow-lg"
                      : headerPromoted
                        ? "border-violet-300/60 bg-violet-50/30"
                        : "border-brq-border bg-brq-card"
                  }`}
                >
                  <div className="mb-3 flex shrink-0 items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-brq-text">
                        {leaderName}
                      </div>
                      {leaderJob && (
                        <div className="text-xs text-gray-500">{leaderJob}</div>
                      )}
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${
                        headerPromoted
                          ? "bg-violet-600/15 text-violet-900"
                          : "bg-brq-blue/10 text-brq-blue"
                      }`}
                    >
                      {memberIds.length} {memberIds.length === 1 ? "pessoa" : "pessoas"}
                    </span>
                  </div>
                  {!isLeaderCollapsed && (
                    <div className="min-h-0 flex-1 space-y-2">
                      {memberIds.map((mid) =>
                        renderCard(mid, {
                          draggable: true,
                          timeMemberMenu: buildTimeMenu(mid),
                          transferHighlight: Boolean(
                            boardTimeManual.transfers[mid]?.wasTransferred
                          ),
                        })
                      )}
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
            transferHighlight={Boolean(boardTimeManual.transfers[draggingId]?.wasTransferred)}
            coordinatorPromotedHighlight={Boolean(
              boardTimeManual.promotedToCoordinator[draggingId]?.wasPromotedToCoordinator
            )}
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
