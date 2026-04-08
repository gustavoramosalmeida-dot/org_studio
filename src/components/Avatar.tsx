import { useState, useMemo } from "react";
import { GRAPH_BACKEND_URL } from "../config.js";

export type AvatarProps = {
  /** User ID (GUID) or UPN/email for the photo API (idOrUpn). Prefer UPN/email when available. */
  id: string;
  /** Display name for alt text and initials fallback. */
  name: string;
  /** Display size in pixels (width and height). Use 24/32/48/64/96 by context. Default 36. */
  size?: number;
  /** Requested photo size from Graph (e.g. "48x48", "96x96"). Default 48x48 for lists. */
  photoSize?: string;
  className?: string;
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  const first = parts[0]!.charAt(0);
  const last = parts[parts.length - 1]!.charAt(0);
  return `${first}${last}`.toUpperCase();
}

/**
 * Avatar: photo from backend proxy or fallback circle with initials.
 * Uses stable src (no cache-buster) so the browser and backend cache reduce repeated requests.
 */
export function Avatar({
  id,
  name,
  size = 36,
  photoSize = "48x48",
  className = "",
}: AvatarProps) {
  const [hasError, setHasError] = useState(false);

  const photoUrl = useMemo(() => {
    if (!id || id.trim() === "") return null;
    return `${GRAPH_BACKEND_URL}/api/graph/users/${encodeURIComponent(id)}/photo?size=${photoSize}`;
  }, [id, photoSize]);

  const initials = useMemo(() => getInitials(name ?? ""), [name]);

  const showFallback = hasError || !photoUrl;

  if (showFallback) {
    return (
      <div
        className={`flex shrink-0 items-center justify-center rounded-full bg-gray-300 text-brq-text font-semibold ${className}`}
        style={{ width: size, height: size, fontSize: Math.max(10, size * 0.4) }}
        aria-hidden
      >
        {initials}
      </div>
    );
  }

  return (
    <img
      src={photoUrl!}
      alt={`Foto de ${name || id}`}
      width={size}
      height={size}
      className={`shrink-0 rounded-full object-cover ${className}`}
      loading="lazy"
      decoding="async"
      onError={() => setHasError(true)}
    />
  );
}
