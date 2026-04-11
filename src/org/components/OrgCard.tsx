import React, { useCallback, useRef, useEffect } from "react";
import type { OrgPerson } from "../../domain/org/types.js";
import { Avatar } from "../../components/Avatar.js";
import { getPhotoIdentityForExport } from "../../lib/photoIdentity.js";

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
  avatarSize = 48,
}: OrgCardProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    registerNodeEl(id, el);
    return () => registerNodeEl(id, null);
  }, [id, registerNodeEl]);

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
    "group rounded-xl border border-brq-border bg-brq-card px-3 py-2 shadow-sm transition hover:shadow-md hover:border-brq-border cursor-pointer select-none touch-none w-[220px] min-h-[90px] flex flex-col justify-center";
  const ringClass = selected ? "ring-2 ring-brq-blue" : matched ? "ring-2 ring-brq-orange/80" : "";
  const dropClass = dropTarget ? "ring-2 ring-brq-blue border-brq-blue/30" : "";

  return (
    <div
      ref={ref}
      data-nodeid={id}
      role="button"
      tabIndex={0}
      onClick={handleClick}
      onPointerDown={draggable && onPointerDown ? (e) => onPointerDown(id, e) : undefined}
      className={[base, ringClass, dropClass].filter(Boolean).join(" ")}
      style={draggable ? { cursor: "grab" } : undefined}
    >
      <div className="flex items-start justify-between gap-2">
        <Avatar
          id={getPhotoIdentityForExport(person, id)}
          name={person?.displayName ?? id}
          size={avatarSize}
          photoSize={avatarSize >= 64 ? "96x96" : "48x48"}
          className="mt-0.5"
        />
        <div className="min-w-0 flex-1">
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
