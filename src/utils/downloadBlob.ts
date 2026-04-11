/** TTL generoso: segurança do download > liberação agressiva de memória (Edge/Chromium). */
const DOWNLOAD_TTL_MS = 5 * 60 * 1000;

type ActiveDownload = {
  url: string;
  anchor: HTMLAnchorElement;
  fileName: string;
  createdAt: number;
};

const ACTIVE_DOWNLOADS: ActiveDownload[] = [];

let unloadCleanupRegistered = false;

const isDownloadDev =
  typeof import.meta !== "undefined" &&
  import.meta.env?.DEV === true &&
  import.meta.env?.MODE !== "test";

export type DownloadBlobOptions = {
  /** Para logs DEV (comparação PPT vs PDF). */
  exportKind?: "ppt" | "pdf";
};

export type ExportBlobKind = "ppt" | "pdf";

/** Resposta vazia ou inválida após `await res.blob()` (PPT/PDF). */
export const EXPORT_FILE_EMPTY_OR_INVALID = "O arquivo retornou vazio ou inválido.";

/**
 * Valida o corpo após `await res.blob()` antes do download (PPT/PDF).
 * Lança com mensagem adequada para blob vazio ou não-Blob.
 */
export function ensureExportResponseBlob(blob: unknown, _kind: ExportBlobKind): Blob {
  if (!(blob instanceof Blob)) {
    throw new Error("Download inválido: blob não foi criado.");
  }
  if (blob.size <= 0) {
    throw new Error(EXPORT_FILE_EMPTY_OR_INVALID);
  }
  return blob;
}

function removeDownloadEntryAt(index: number): void {
  const item = ACTIVE_DOWNLOADS[index];
  if (!item) return;
  try {
    item.anchor.remove();
  } catch {
    /* ignore */
  }
  try {
    URL.revokeObjectURL(item.url);
  } catch {
    /* ignore */
  }
  ACTIVE_DOWNLOADS.splice(index, 1);
}

/**
 * Remove entradas expiradas (TTL). Chamado antes de cada novo download e no unload global.
 */
function cleanupExpiredDownloads(): void {
  const now = Date.now();
  let removed = 0;

  for (let i = ACTIVE_DOWNLOADS.length - 1; i >= 0; i -= 1) {
    const item = ACTIVE_DOWNLOADS[i]!;
    if (now - item.createdAt >= DOWNLOAD_TTL_MS) {
      if (isDownloadDev) {
        console.info("[download] lazy cleanup (TTL)", {
          fileName: item.fileName,
          ageMs: now - item.createdAt,
          remainingBefore: ACTIVE_DOWNLOADS.length,
        });
      }
      removeDownloadEntryAt(i);
      removed += 1;
    }
  }

  if (isDownloadDev && removed > 0) {
    console.info("[download] cleanupExpiredDownloads done", {
      removed,
      activeRemaining: ACTIVE_DOWNLOADS.length,
    });
  }
}

function cleanupAllDownloads(): void {
  if (isDownloadDev && ACTIVE_DOWNLOADS.length > 0) {
    console.info("[download] cleanup all on page unload", { count: ACTIVE_DOWNLOADS.length });
  }
  for (let i = ACTIVE_DOWNLOADS.length - 1; i >= 0; i -= 1) {
    removeDownloadEntryAt(i);
  }
}

function ensureUnloadCleanupRegistered(): void {
  if (unloadCleanupRegistered || typeof window === "undefined") return;
  unloadCleanupRegistered = true;
  window.addEventListener("pagehide", cleanupAllDownloads);
  window.addEventListener("beforeunload", cleanupAllDownloads);
}

/**
 * Download programático de um Blob (ex.: resposta do backend).
 * objectURL, elemento anchor com download, click em requestAnimationFrame; cleanup tardio (TTL + próximo
 * download + pagehide/beforeunload) para não revogar o blob antes do Edge/Chromium concluir o download.
 */
export function downloadBlob(blob: Blob, fileName: string, options?: DownloadBlobOptions): void {
  if (!(blob instanceof Blob)) {
    throw new Error("Download inválido: blob não foi criado.");
  }
  if (blob.size <= 0) {
    throw new Error(EXPORT_FILE_EMPTY_OR_INVALID);
  }

  ensureUnloadCleanupRegistered();
  cleanupExpiredDownloads();

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.style.display = "none";
  document.body.appendChild(anchor);

  ACTIVE_DOWNLOADS.push({
    url,
    anchor,
    fileName,
    createdAt: Date.now(),
  });

  const exportKind = options?.exportKind ?? "";
  if (isDownloadDev) {
    console.info(`[download] start${exportKind ? `[export=${exportKind}]` : ""}`, {
      fileName,
      blobSize: blob.size,
      blobType: blob.type || "(empty)",
      activeDownloads: ACTIVE_DOWNLOADS.length,
    });
  }

  requestAnimationFrame(() => {
    anchor.click();
  });
}
