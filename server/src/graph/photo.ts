import { getGraphAccessToken } from "./client.js";

const GRAPH_BASE = "https://graph.microsoft.com/v1.0";

const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6h
const NEGATIVE_CACHE_TTL_MS = 15 * 60 * 1000; // 15 min for 404/403
const CACHE_MAX = 500;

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
  const key = cacheKey(idOrUpn, size);
  const cached = getCached(key);
  if (cached) {
    if (process.env.DEBUG && "null" in cached) {
      console.debug("[graph/photo] cache hit (negative)");
    }
    if ("null" in cached) return null;
    return { buf: cached.buf, contentType: cached.contentType };
  }

  const encoded = encodeURIComponent(idOrUpn);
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

  if (res.status === 404 || res.status === 403) {
    setCached(key, { null: true, expiresAt: Date.now() + NEGATIVE_CACHE_TTL_MS });
    if (process.env.DEBUG) console.debug("[graph/photo] no photo", res.status);
    return null;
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
  return { buf, contentType };
}

/**
 * Fetch user photo with fallback: try sized endpoint first, then /photo/$value.
 */
export async function fetchUserPhotoWithFallback(
  idOrUpn: string,
  size?: string
): Promise<{ buf: Buffer; contentType: string } | null> {
  if (size) {
    const sized = await fetchUserPhoto(idOrUpn, size);
    if (sized) return sized;
    return fetchUserPhoto(idOrUpn, undefined);
  }
  return fetchUserPhoto(idOrUpn, undefined);
}
