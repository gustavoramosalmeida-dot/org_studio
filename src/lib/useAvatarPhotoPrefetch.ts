import { useState, useEffect } from "react";

export type AvatarPhotoPrefetchStatus = "idle" | "loading" | "ok" | "none";

function cacheKey(identity: string, photoSize: string): string {
  return `${identity}|${photoSize}`;
}

/** Converte blob de imagem em data URL (base64) — compatível com html-to-image / toPng (evita `blob:`). */
export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => resolve(String(reader.result));
    reader.readAsDataURL(blob);
  });
}

/** Cache de data URLs por identidade + tamanho (sessão). */
const dataUrlCache = new Map<string, string>();

const inflight = new Map<string, Promise<string | null>>();

/**
 * Pré-carrega foto via fetch; só após 200 + imagem materializa data URL (`data:image/...;base64,...`).
 * Deduplica requisições simultâneas pela mesma chave.
 */
export async function prefetchAvatarPhotoDataUrl(
  identity: string,
  photoSize: string
): Promise<string | null> {
  const key = cacheKey(identity, photoSize);
  const hit = dataUrlCache.get(key);
  if (hit) return hit;

  let pending = inflight.get(key);
  if (!pending) {
    pending = (async (): Promise<string | null> => {
      const url = `/api/graph/users/${encodeURIComponent(identity)}/photo?size=${encodeURIComponent(photoSize)}&src=export`;
      const res = await fetch(url, { credentials: "include" });
      if (res.status !== 200) return null;
      const ct = res.headers.get("content-type") ?? "";
      if (!ct.includes("image")) return null;
      const blob = await res.blob();
      const dataUrl = await blobToDataUrl(blob);
      dataUrlCache.set(key, dataUrl);
      return dataUrl;
    })().finally(() => {
      inflight.delete(key);
    });
    inflight.set(key, pending);
  }
  return pending;
}

/** Data URL em cache ou `null`. */
export function getCachedPhotoDataUrl(identity: string, photoSize: string): string | null {
  const t = identity.trim();
  if (!t) return null;
  return dataUrlCache.get(cacheKey(t, photoSize)) ?? null;
}

/**
 * Uma identidade: preenche cache; retorna se há foto (`ok`) ou não (`none`).
 */
export async function prefetchPhotoDataUrl(
  identity: string,
  photoSize: string
): Promise<"ok" | "none"> {
  const t = identity.trim();
  if (!t) return "none";
  const key = cacheKey(t, photoSize);
  if (dataUrlCache.has(key)) return "ok";
  const data = await prefetchAvatarPhotoDataUrl(t, photoSize);
  return data ? "ok" : "none";
}

/**
 * Prefetch em lote com concorrência limitada; para de agendar novos trabalhos após `budgetMs` (requisições já iniciadas completam).
 */
export async function prefetchMany(
  identities: string[],
  photoSize: string,
  opts: { concurrency: number; budgetMs: number }
): Promise<{ ok: number; none: number; pending: number }> {
  const unique = [...new Set(identities.map((s) => s.trim()).filter(Boolean))];
  const concurrency = Math.max(1, opts.concurrency);
  const budgetMs = opts.budgetMs;
  const start = Date.now();
  let ok = 0;
  let none = 0;
  const queue = [...unique];

  async function worker(): Promise<void> {
    for (;;) {
      if (Date.now() - start >= budgetMs) return;
      const id = queue.shift();
      if (!id) return;
      const r = await prefetchPhotoDataUrl(id, photoSize);
      if (r === "ok") ok += 1;
      else none += 1;
    }
  }

  const nWorkers = Math.min(concurrency, Math.max(1, unique.length));
  await Promise.all(Array.from({ length: nWorkers }, () => worker()));

  const processed = ok + none;
  const pending = Math.max(0, unique.length - processed);
  return { ok, none, pending };
}

/** Para testes: limpar cache (evita vazamento entre casos). */
export function __resetAvatarPhotoPrefetchCacheForTests(): void {
  dataUrlCache.clear();
  inflight.clear();
}

export type UseAvatarPhotoPrefetchOptions = {
  identity: string | null;
  /** Ex.: `"96x96"` (mesmo formato da query do servidor). */
  photoSize: string;
  enabled: boolean;
};

export type UseAvatarPhotoPrefetchResult = {
  status: AvatarPhotoPrefetchStatus;
  /** Data URL (`data:image/...`) quando ok; nome `objectUrl` mantido por compatibilidade com call sites. */
  objectUrl: string | undefined;
};

/**
 * Export-only (legado): pré-carrega foto com `fetch`.
 * Preferir warmup em `App` + `getCachedPhotoDataUrl` no Avatar para export PPT.
 */
export function useAvatarPhotoPrefetch(
  options: UseAvatarPhotoPrefetchOptions
): UseAvatarPhotoPrefetchResult {
  const { identity, photoSize, enabled } = options;

  const [state, setState] = useState<UseAvatarPhotoPrefetchResult>(() => {
    if (!enabled || !identity) {
      return { status: "none", objectUrl: undefined };
    }
    const cached = dataUrlCache.get(cacheKey(identity, photoSize));
    if (cached) {
      return { status: "ok", objectUrl: cached };
    }
    return { status: "idle", objectUrl: undefined };
  });

  useEffect(() => {
    if (!enabled || !identity) {
      setState({ status: "none", objectUrl: undefined });
      return;
    }

    const key = cacheKey(identity, photoSize);
    const cached = dataUrlCache.get(key);
    if (cached) {
      setState({ status: "ok", objectUrl: cached });
      return;
    }

    setState({ status: "loading", objectUrl: undefined });
    let cancelled = false;

    void prefetchAvatarPhotoDataUrl(identity, photoSize).then((dataUrl) => {
      if (cancelled) return;
      if (dataUrl) {
        setState({ status: "ok", objectUrl: dataUrl });
      } else {
        setState({ status: "none", objectUrl: undefined });
      }
    });

    return () => {
      cancelled = true;
    };
  }, [identity, photoSize, enabled]);

  return state;
}
