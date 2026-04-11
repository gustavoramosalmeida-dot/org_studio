import { getGraphAccessToken } from "./client.js";
import { isValidPhotoIdentity } from "./photoIdentity.js";

const GRAPH_BASE = "https://graph.microsoft.com/v1.0";

const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6h
const NEGATIVE_CACHE_TTL_MS = 15 * 60 * 1000; // 15 min for 404/403/invalid identity
const CACHE_MAX = 500;

/** Evita spam de WARN para o mesmo id (Graph 400 InvalidTargetIdentity). */
const graph400InvalidWarned = new Set<string>();

type CacheEntry =
  | { buf: Buffer; contentType: string; expiresAt: number }
  | { null: true; expiresAt: number };

const cache = new Map<string, CacheEntry>();
const keyOrder: string[] = [];

function cacheKey(idOrUpn: string, size: string | undefined): string {
  return `${idOrUpn}|${size ?? "orig"}`;
}

function getCached(key: string): CacheEntry | undefined {
  const entry = cache.get(key);
  if (!entry) return undefined;
  if (entry.expiresAt < Date.now()) {
    cache.delete(key);
    const i = keyOrder.indexOf(key);
    if (i !== -1) keyOrder.splice(i, 1);
    return undefined;
  }
  return entry;
}

function setCached(key: string, entry: CacheEntry): void {
  if (cache.size >= CACHE_MAX && !cache.has(key)) {
    const oldest = keyOrder.shift();
    if (oldest) cache.delete(oldest);
  }
  if (!cache.has(key)) keyOrder.push(key);
  cache.set(key, entry);
  if (process.env.DEBUG) {
    console.debug("[graph/photo] cache set", "null" in entry ? "negative" : "hit");
  }
}

function warn400InvalidOnce(idOrUpn: string): void {
  if (graph400InvalidWarned.has(idOrUpn)) return;
  graph400InvalidWarned.add(idOrUpn);
  if (graph400InvalidWarned.size > 300) graph400InvalidWarned.clear();
  const short = idOrUpn.length > 36 ? `${idOrUpn.slice(0, 18)}…` : idOrUpn;
  console.warn(`[graph/photo] Graph 400 invalid target identity; negative cache 15m (${short})`);
}

function isInvalidTargetIdentityError(status: number, bodyText: string): boolean {
  if (status !== 400) return false;
  if (/InvalidTargetIdentity|ErrorBadRequestInvalidTargetIdentity/i.test(bodyText)) return true;
  try {
    const j = JSON.parse(bodyText) as { error?: { code?: string; message?: string } };
    const c = j?.error?.code ?? "";
    const m = j?.error?.message ?? "";
    return /InvalidTargetIdentity/i.test(c) || /InvalidTargetIdentity/i.test(m);
  } catch {
    return false;
  }
}

function extractErrorCode(bodyText: string): string | undefined {
  try {
    const j = JSON.parse(bodyText) as { error?: { code?: string } };
    const c = j?.error?.code;
    return typeof c === "string" && c.length > 0 ? c : undefined;
  } catch {
    return undefined;
  }
}

export type PhotoCacheKind = "hit" | "miss" | "negHit";

export type PhotoFetchMeta = {
  cache: PhotoCacheKind;
  /** `null` quando não houve chamada HTTP ao Graph (ex.: hit em cache). */
  graphStatus: number | null;
  attempt?: "photos/size" | "photo" | "photos/size+photo";
  errorCode?: string;
  durationMs: number;
  /**
   * Endpoints lógicos tentados, ex.: `photos/96x96`, `photo/$value`, ou `photos/96x96->photo/$value` no fallback.
   */
  tried: string;
  /**
   * Path do Graph (sem host/token), ex.: `/v1.0/users/{id}/photos/96x96/$value` — `{id}` placeholder.
   * Reflete o endpoint que definiu o resultado (sucesso ou última resposta relevante).
   */
  graphUrlPath: string;
};

export type PhotoFetchResult = {
  status: "photo" | "no_photo";
  buffer?: Buffer;
  contentType?: string;
  meta: PhotoFetchMeta;
};

type AttemptLabel = "photos/size" | "photo";

type SingleAttempt = {
  photo: { buf: Buffer; contentType: string } | null;
  cache: PhotoCacheKind;
  graphStatus: number | null;
  durationMs: number;
  errorCode?: string;
  /** Ex.: `photos/96x96` ou `photo/$value` */
  tried: string;
  /** Path sem host; `{id}` placeholder. */
  graphUrlPath: string;
};

/** Rótulo curto do endpoint (alinhado ao log [PHOTO] tried). */
function triedLabelForSize(size: string | undefined): string {
  if (size) return `photos/${size}`;
  return "photo/$value";
}

/** Path relativo ao host graph.microsoft.com (v1.0), sem PII. */
function graphUrlPathForSize(size: string | undefined): string {
  if (size) return `/v1.0/users/{id}/photos/${size}/$value`;
  return `/v1.0/users/{id}/photo/$value`;
}

function mergeCacheTwo(a1: { cache: PhotoCacheKind }, a2: { cache: PhotoCacheKind }): PhotoCacheKind {
  if (a1.cache === "miss" || a2.cache === "miss") return "miss";
  if (a1.cache === "hit" || a2.cache === "hit") return "hit";
  return "negHit";
}

/**
 * Uma tentativa Graph (tamanho específico ou foto original).
 */
async function fetchUserPhotoOnce(
  idOrUpn: string,
  size: string | undefined,
  _attemptLabel: AttemptLabel
): Promise<SingleAttempt> {
  const t0 = Date.now();
  const trimmed = idOrUpn.trim();
  const tried = triedLabelForSize(size);
  const graphUrlPath = graphUrlPathForSize(size);

  if (!isValidPhotoIdentity(trimmed)) {
    const key = cacheKey(trimmed, size);
    setCached(key, { null: true, expiresAt: Date.now() + NEGATIVE_CACHE_TTL_MS });
    return {
      photo: null,
      cache: "negHit",
      graphStatus: null,
      durationMs: Date.now() - t0,
      tried,
      graphUrlPath,
    };
  }

  const key = cacheKey(trimmed, size);
  const cached = getCached(key);
  if (cached) {
    if (process.env.DEBUG && "null" in cached) {
      console.debug("[graph/photo] cache hit (negative)");
    }
    if ("null" in cached) {
      return {
        photo: null,
        cache: "negHit",
        graphStatus: null,
        durationMs: Date.now() - t0,
        tried,
        graphUrlPath,
      };
    }
    return {
      photo: { buf: cached.buf, contentType: cached.contentType },
      cache: "hit",
      graphStatus: null,
      durationMs: Date.now() - t0,
      tried,
      graphUrlPath,
    };
  }

  const encoded = encodeURIComponent(trimmed);
  const token = await getGraphAccessToken();
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
  };

  let url: string;
  if (size) {
    url = `${GRAPH_BASE}/users/${encoded}/photos/${size}/$value`;
  } else {
    url = `${GRAPH_BASE}/users/${encoded}/photo/$value`;
  }

  let res: Response;
  try {
    res = await fetch(url, { headers });
  } catch (err) {
    if (process.env.DEBUG) console.debug("[graph/photo] fetch error", err);
    throw err;
  }

  const graphStatus = res.status;

  if (res.status === 404 || res.status === 403) {
    setCached(key, { null: true, expiresAt: Date.now() + NEGATIVE_CACHE_TTL_MS });
    if (process.env.DEBUG) console.debug("[graph/photo] no photo", res.status);
    return {
      photo: null,
      cache: "miss",
      graphStatus,
      durationMs: Date.now() - t0,
      tried,
      graphUrlPath,
    };
  }

  if (res.status === 400) {
    const text = await res.text();
    if (isInvalidTargetIdentityError(400, text)) {
      setCached(key, { null: true, expiresAt: Date.now() + NEGATIVE_CACHE_TTL_MS });
      warn400InvalidOnce(trimmed);
      return {
        photo: null,
        cache: "miss",
        graphStatus,
        durationMs: Date.now() - t0,
        errorCode: extractErrorCode(text) ?? "InvalidTargetIdentity",
        tried,
        graphUrlPath,
      };
    }
    throw new Error(`Graph photo 400: ${text.slice(0, 200)}`);
  }

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Graph photo ${res.status}: ${text.slice(0, 200)}`);
  }

  const contentType = res.headers.get("content-type") ?? "image/jpeg";
  const arrayBuffer = await res.arrayBuffer();
  const buf = Buffer.from(arrayBuffer);
  setCached(key, {
    buf,
    contentType,
    expiresAt: Date.now() + CACHE_TTL_MS,
  });
  return {
    photo: { buf, contentType },
    cache: "miss",
    graphStatus,
    durationMs: Date.now() - t0,
    tried,
    graphUrlPath,
  };
}

/**
 * Fetch user photo from Microsoft Graph.
 * idOrUpn: user ID (GUID) or userPrincipalName/email.
 * size: optional, e.g. "96x96", "48x48". Graph supports 48x48, 96x96, 120x120, 240x240, etc.
 * Returns { buf, contentType } or null if no photo (404/403).
 */
export async function fetchUserPhoto(
  idOrUpn: string,
  size?: string
): Promise<{ buf: Buffer; contentType: string } | null> {
  const label: AttemptLabel = size ? "photos/size" : "photo";
  const r = await fetchUserPhotoOnce(idOrUpn, size, label);
  return r.photo;
}

/**
 * Fetch user photo with fallback: try sized endpoint first, then /photo/$value.
 */
export async function fetchUserPhotoWithFallback(
  idOrUpn: string,
  size?: string
): Promise<PhotoFetchResult> {
  const tAll = Date.now();
  if (size) {
    const a1 = await fetchUserPhotoOnce(idOrUpn, size, "photos/size");
    if (a1.photo) {
      return {
        status: "photo",
        buffer: a1.photo.buf,
        contentType: a1.photo.contentType,
        meta: {
          cache: a1.cache,
          graphStatus: a1.graphStatus,
          attempt: "photos/size",
          durationMs: Date.now() - tAll,
          errorCode: a1.errorCode,
          tried: a1.tried,
          graphUrlPath: a1.graphUrlPath,
        },
      };
    }
    const a2 = await fetchUserPhotoOnce(idOrUpn, undefined, "photo");
    const triedChain = `${a1.tried}->${a2.tried}`;
    if (a2.photo) {
      return {
        status: "photo",
        buffer: a2.photo.buf,
        contentType: a2.photo.contentType,
        meta: {
          cache: mergeCacheTwo(a1, a2),
          graphStatus: a2.graphStatus ?? a1.graphStatus,
          attempt: "photos/size+photo",
          durationMs: Date.now() - tAll,
          errorCode: a2.errorCode ?? a1.errorCode,
          tried: triedChain,
          graphUrlPath: a2.graphUrlPath,
        },
      };
    }
    return {
      status: "no_photo",
      meta: {
        cache: mergeCacheTwo(a1, a2),
        graphStatus: a2.graphStatus ?? a1.graphStatus,
        attempt: "photos/size+photo",
        durationMs: Date.now() - tAll,
        errorCode: a2.errorCode ?? a1.errorCode,
        tried: triedChain,
        graphUrlPath: a2.graphUrlPath,
      },
    };
  }
  const a = await fetchUserPhotoOnce(idOrUpn, undefined, "photo");
  if (a.photo) {
    return {
      status: "photo",
      buffer: a.photo.buf,
      contentType: a.photo.contentType,
      meta: {
        cache: a.cache,
        graphStatus: a.graphStatus,
        attempt: "photo",
        durationMs: Date.now() - tAll,
        errorCode: a.errorCode,
        tried: a.tried,
        graphUrlPath: a.graphUrlPath,
      },
    };
  }
  return {
    status: "no_photo",
    meta: {
      cache: a.cache,
      graphStatus: a.graphStatus,
      attempt: "photo",
      durationMs: Date.now() - tAll,
      errorCode: a.errorCode,
      tried: a.tried,
      graphUrlPath: a.graphUrlPath,
    },
  };
}
