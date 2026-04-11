import { useState, useMemo, useEffect, useLayoutEffect, useRef, useCallback } from "react";
import { resolvePhotoIdentity } from "../lib/photoIdentity.js";
import { getCachedPhotoDataUrl } from "../lib/useAvatarPhotoPrefetch.js";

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
  /**
   * Se false, não monta `<img>` (só iniciais). Útil no export PPT em massa (membros do time).
   */
  showPhoto?: boolean;
  /** Offscreen / export: use `eager` para não depender de lazy-load fora da viewport. */
  loading?: "eager" | "lazy";
  /**
   * `direct`: `<img src="/api/graph/...">` (UI normal).
   * `prefetch`: só lê data URL do cache (warmup em `App`); export PPT.
   */
  photoStrategy?: "direct" | "prefetch";
  /**
   * Export PPT: incrementar após `prefetchMany` no App para reler `getCachedPhotoDataUrl`.
   */
  pptPrefetchEpoch?: number;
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
 * Avatar: foto quando identidade válida; iniciais sempre embaixo.
 * `prefetch`: data URL só do cache (warmup orquestrado no App).
 */
export function Avatar({
  id,
  name,
  size = 36,
  photoSize = "48x48",
  className = "",
  showPhoto = true,
  loading = "lazy",
  photoStrategy = "direct",
  pptPrefetchEpoch = 0,
}: AvatarProps) {
  const [imgLoaded, setImgLoaded] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const imgRef = useRef<HTMLImageElement | null>(null);

  const identity = useMemo(() => resolvePhotoIdentity(id), [id]);

  const photoUrl = useMemo(() => {
    if (!showPhoto || !identity || photoStrategy === "prefetch") return null;
    return `/api/graph/users/${encodeURIComponent(identity)}/photo?size=${encodeURIComponent(photoSize)}&src=ui`;
  }, [identity, photoSize, showPhoto, photoStrategy]);

  /** Só para `direct`: reset ao trocar URL. */
  const directUrlKey = photoStrategy === "direct" ? photoUrl ?? "" : "";
  useEffect(() => {
    setImgLoaded(false);
    setImgFailed(false);
  }, [identity, photoStrategy, directUrlKey]);

  const cachedPrefetchUrl = useMemo(() => {
    if (photoStrategy !== "prefetch" || !showPhoto || !identity) return null;
    return getCachedPhotoDataUrl(identity, photoSize);
  }, [photoStrategy, showPhoto, identity, photoSize, pptPrefetchEpoch]);

  const initials = useMemo(() => getInitials(name ?? ""), [name]);

  const showImgDirect = photoStrategy === "direct" && Boolean(photoUrl && !imgFailed);
  const showImgPrefetch =
    photoStrategy === "prefetch" &&
    showPhoto &&
    Boolean(cachedPrefetchUrl) &&
    !imgFailed;

  const showImg = showImgDirect || showImgPrefetch;
  const imgSrc =
    photoStrategy === "prefetch" ? cachedPrefetchUrl ?? "" : photoUrl ?? "";

  const prefetchImgVisible = photoStrategy === "prefetch" && showImgPrefetch;

  /** Imagem em cache: `onLoad` pode não disparar de novo (Strict Mode / remount). */
  const syncLoadedIfComplete = useCallback(() => {
    const el = imgRef.current;
    if (!el || imgFailed) return;
    if (el.complete && el.naturalHeight > 0) {
      setImgLoaded(true);
    }
  }, [imgFailed]);

  useLayoutEffect(() => {
    syncLoadedIfComplete();
  }, [directUrlKey, imgSrc, showImg, syncLoadedIfComplete]);

  const photoCoversAvatar =
    !imgFailed &&
    (prefetchImgVisible || (photoStrategy === "direct" && imgLoaded && showImgDirect));

  return (
    <div
      className={`relative shrink-0 overflow-hidden rounded-full ${className}`}
      style={{ width: size, height: size }}
      title={name || undefined}
      aria-label={name ? `Avatar de ${name}` : undefined}
    >
      <div
        className={`absolute inset-0 z-0 flex items-center justify-center bg-gray-300 text-brq-text font-semibold transition-opacity duration-150 ${
          photoCoversAvatar ? "opacity-0" : "opacity-100"
        }`}
        style={{ fontSize: Math.max(10, size * 0.4) }}
        aria-hidden
      >
        {initials}
      </div>
      {showImg && imgSrc ? (
        <img
          ref={imgRef}
          src={imgSrc}
          alt={
            prefetchImgVisible || imgLoaded ? `Foto de ${name || identity}` : ""
          }
          width={size}
          height={size}
          className={`absolute inset-0 z-[1] h-full w-full rounded-full object-cover ${
            prefetchImgVisible
              ? "opacity-100"
              : `transition-opacity duration-150 ${imgLoaded ? "opacity-100" : "opacity-0"}`
          }`}
          loading={loading}
          decoding={prefetchImgVisible ? "sync" : "async"}
          crossOrigin={photoStrategy === "prefetch" ? undefined : "anonymous"}
          referrerPolicy="no-referrer"
          onLoad={() => {
            setImgLoaded(true);
          }}
          onError={() => {
            setImgFailed(true);
            setImgLoaded(false);
          }}
        />
      ) : null}
    </div>
  );
}
