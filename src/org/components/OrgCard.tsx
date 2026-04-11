import React, { useCallback, useEffect, useRef, useState } from "react";
import type { OrgPerson } from "../../domain/org/types.js";
import { Avatar } from "../../components/Avatar.js";
import { getPhotoIdentityForExport } from "../../lib/photoIdentity.js";

export type TimeMemberMenuProps = {
  moveTargets: { id: string; name: string }[];
  currentLeaderId: string;
  onMoveTo: (leaderId: string) => void;
  onBecomeCoordinator: () => void;
  transferHighlight?: boolean;
};

export type OrgCardProps = {
  id: string;
  person: OrgPerson | undefined;
  selected: boolean;
  matched: boolean;
  collapsed: boolean;
  hasChildren: boolean;
  onToggleCollapse: (id: string) => void;
  onSelect: (id: string) => void;
  registerNodeEl: (id: string, el: HTMLElement | null) => void;
  draggable?: boolean;
  onPointerDown?: (id: string, e: React.PointerEvent) => void;
  dropTarget?: boolean;
  /** Overlay — transferência manual entre times TIME. */
  transferHighlight?: boolean;
  /** Overlay — promovido a coordenador localmente. */
  coordinatorPromotedHighlight?: boolean;
  /** Menu “Movimentar para” / “Virar coordenador” (apenas integrantes TIME). */
  timeMemberMenu?: TimeMemberMenuProps;
  /** Avatar size in px. TIME: 48; Coordenação/Topo: 64. Default 48. */
  avatarSize?: number;
};

function OrgCardInner({
  id,
  person,
  selected,
  matched,
  collapsed,
  hasChildren,
  onToggleCollapse,
  onSelect,
  registerNodeEl,
  draggable = false,
  onPointerDown,
  dropTarget = false,
  transferHighlight = false,
  coordinatorPromotedHighlight = false,
  timeMemberMenu,
  avatarSize = 48,
}: OrgCardProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [moveOpen, setMoveOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    registerNodeEl(id, el);
    return () => registerNodeEl(id, null);
  }, [id, registerNodeEl]);

  useEffect(() => {
    if (!menuOpen && !moveOpen) return;
    const close = (e: MouseEvent) => {
      const t = e.target as Node;
      if (menuRef.current?.contains(t)) return;
      setMenuOpen(false);
      setMoveOpen(false);
    };
    window.addEventListener("click", close, true);
    return () => window.removeEventListener("click", close, true);
  }, [menuOpen, moveOpen]);

  const handleToggle = useCallback(
    (ev: React.MouseEvent) => {
      ev.stopPropagation();
      onToggleCollapse(id);
    },
    [id, onToggleCollapse]
  );

  const handleClick = useCallback(
    (ev: React.MouseEvent) => {
      ev.stopPropagation();
      onSelect(id);
    },
    [id, onSelect]
  );

  const base =
    "group rounded-xl border border-brq-border bg-brq-card px-3 py-2 shadow-sm transition hover:shadow-md hover:border-brq-border cursor-pointer select-none touch-none w-[220px] min-h-[90px] flex flex-col justify-center relative";
  const ringClass = selected ? "ring-2 ring-brq-blue" : matched ? "ring-2 ring-brq-orange/80" : "";
  const dropClass = dropTarget ? "ring-2 ring-brq-blue border-brq-blue/30" : "";
  const transferClass = transferHighlight
    ? "border-teal-600/35 bg-teal-50/40 shadow-[inset_3px_0_0_0_rgba(13,148,136,0.65)]"
    : "";
  const coordClass = coordinatorPromotedHighlight
    ? "border-violet-500/35 bg-violet-50/50 shadow-[inset_3px_0_0_0_rgba(109,40,217,0.45)]"
    : "";

  return (
    <div
      ref={ref}
      data-nodeid={id}
      role="button"
      tabIndex={0}
      onClick={handleClick}
      onPointerDown={draggable && onPointerDown ? (e) => onPointerDown(id, e) : undefined}
      className={[base, ringClass, dropClass, transferClass, coordClass].filter(Boolean).join(" ")}
      style={draggable ? { cursor: "grab" } : undefined}
    >
      {timeMemberMenu && (
        <div
          ref={menuRef}
          className="absolute right-1 top-1 z-20"
          onClick={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            className="rounded-md border border-brq-border/80 bg-brq-card px-1.5 py-0.5 text-xs font-semibold text-gray-700 shadow-sm hover:bg-gray-50"
            aria-expanded={menuOpen}
            aria-haspopup="true"
            aria-label="Ações do integrante"
            onClick={(e) => {
              e.stopPropagation();
              setMenuOpen((v) => !v);
              setMoveOpen(false);
            }}
          >
            ⋮
          </button>
          {menuOpen && (
            <div className="absolute right-0 top-full mt-1 min-w-[200px] rounded-lg border border-brq-border bg-white py-1 text-left shadow-lg z-50">
              <div className="border-b border-brq-border/60">
                <button
                  type="button"
                  className="flex w-full items-center justify-between px-3 py-2 text-sm text-brq-text hover:bg-gray-50"
                  onClick={() => setMoveOpen((v) => !v)}
                >
                  Movimentar para
                  <span className="text-gray-400">{moveOpen ? "▾" : "▸"}</span>
                </button>
                {moveOpen && (
                  <ul className="max-h-48 overflow-auto border-t border-brq-border/40 bg-brq-bg/80 py-1">
                    {timeMemberMenu.moveTargets.length === 0 ? (
                      <li className="px-3 py-2 text-xs text-gray-500">Nenhum destino</li>
                    ) : (
                      timeMemberMenu.moveTargets.map((t) => (
                        <li key={t.id}>
                          <button
                            type="button"
                            className="w-full px-3 py-1.5 text-left text-sm text-brq-text hover:bg-white"
                            onClick={() => {
                              timeMemberMenu.onMoveTo(t.id);
                              setMenuOpen(false);
                              setMoveOpen(false);
                            }}
                          >
                            {t.name}
                          </button>
                        </li>
                      ))
                    )}
                  </ul>
                )}
              </div>
              <button
                type="button"
                className="w-full px-3 py-2 text-left text-sm text-brq-text hover:bg-gray-50"
                onClick={() => {
                  timeMemberMenu.onBecomeCoordinator();
                  setMenuOpen(false);
                  setMoveOpen(false);
                }}
              >
                Virar coordenador
              </button>
            </div>
          )}
        </div>
      )}
      {transferHighlight && (
        <span
          className="absolute left-2 top-2 rounded bg-teal-700/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-teal-800"
          aria-hidden
        >
          Movido
        </span>
      )}
      {!transferHighlight && coordinatorPromotedHighlight && (
        <span
          className="absolute left-2 top-2 rounded bg-violet-700/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-violet-900"
          aria-hidden
        >
          Coord.
        </span>
      )}
      <div className="flex items-start justify-between gap-2">
        <Avatar
          id={getPhotoIdentityForExport(person, id)}
          name={person?.displayName ?? id}
          size={avatarSize}
          photoSize={avatarSize >= 64 ? "96x96" : "48x48"}
          className="mt-0.5"
        />
        <div className="min-w-0 flex-1 pr-6">
          <div className="truncate text-sm font-semibold text-brq-text">
            {person?.displayName ?? id}
          </div>
          <div className="truncate text-xs text-gray-600">{person?.jobTitle ?? ""}</div>
          <div className="truncate text-[11px] text-gray-500">{person?.department ?? ""}</div>
        </div>
        {hasChildren && (
          <button
            type="button"
            onClick={handleToggle}
            className="shrink-0 rounded-md border border-brq-border bg-brq-card px-2 py-1 text-xs text-gray-600 hover:bg-gray-50"
            aria-label={collapsed ? "Expandir" : "Colapsar"}
            title={collapsed ? "Expandir" : "Colapsar"}
          >
            {collapsed ? "▸" : "▾"}
          </button>
        )}
      </div>
    </div>
  );
}

export const OrgCard = React.memo(OrgCardInner);
