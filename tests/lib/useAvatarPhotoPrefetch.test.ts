import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  prefetchAvatarPhotoDataUrl,
  prefetchMany,
  blobToDataUrl,
  __resetAvatarPhotoPrefetchCacheForTests,
} from "../../src/lib/useAvatarPhotoPrefetch.js";

describe("blobToDataUrl", () => {
  it("produz data:image/ a partir de um PNG mínimo", async () => {
    const blob = new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], { type: "image/png" });
    const dataUrl = await blobToDataUrl(blob);
    expect(dataUrl.startsWith("data:image/png;base64,")).toBe(true);
  });
});

describe("prefetchAvatarPhotoDataUrl", () => {
  beforeEach(() => {
    __resetAvatarPhotoPrefetchCacheForTests();
  });

  afterEach(() => {
    __resetAvatarPhotoPrefetchCacheForTests();
    vi.unstubAllGlobals();
  });

  it("retorna null em 204 e não cacheia", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        status: 204,
        headers: { get: () => "" },
      })
    );
    const a = await prefetchAvatarPhotoDataUrl("user@company.com", "96x96");
    const b = await prefetchAvatarPhotoDataUrl("user@company.com", "96x96");
    expect(a).toBeNull();
    expect(b).toBeNull();
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("retorna data URL em 200, nunca blob:, e reutiliza cache", async () => {
    const blob = new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], { type: "image/png" });
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        status: 200,
        headers: { get: (h: string) => (h.toLowerCase() === "content-type" ? "image/png" : "") },
        blob: () => Promise.resolve(blob),
      })
    );
    const u1 = await prefetchAvatarPhotoDataUrl("a@b.com", "96x96");
    const u2 = await prefetchAvatarPhotoDataUrl("a@b.com", "96x96");
    expect(u1).toMatch(/^data:image\//);
    expect(u1).not.toMatch(/^blob:/);
    expect(u2).toBe(u1);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("prefetchMany deduplica e conta ok/none", async () => {
    const blob = new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], { type: "image/png" });
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        status: 200,
        headers: { get: (h: string) => (h.toLowerCase() === "content-type" ? "image/png" : "") },
        blob: () => Promise.resolve(blob),
      })
    );
    const r = await prefetchMany(["a@a.com", "a@a.com", "b@b.com"], "96x96", {
      concurrency: 2,
      budgetMs: 5000,
    });
    expect(r.ok).toBe(2);
    expect(r.none).toBe(0);
    expect(r.pending).toBe(0);
  });

  it("guardrail: resultado com foto começa com data:image/", async () => {
    const blob = new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type: "image/jpeg" });
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        status: 200,
        headers: { get: (h: string) => (h.toLowerCase() === "content-type" ? "image/jpeg" : "") },
        blob: () => Promise.resolve(blob),
      })
    );
    const u = await prefetchAvatarPhotoDataUrl("guard@x.com", "48x48");
    expect(u).not.toBeNull();
    expect(u!.startsWith("data:image/")).toBe(true);
  });
});
