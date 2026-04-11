/**
 * Espera o melhor esforço por `<img>` no container: imagens quebradas (naturalWidth 0 / error)
 * não bloqueiam indefinidamente; retorna `failedSrcs` para log/diagnóstico.
 */

export type WaitForImagesOptions = {
  timeoutMs?: number;
  /** Não lança por falha de imagem individual; só aguarda janela de tempo por img pendente. */
  mode?: "best-effort";
  /**
   * Só as primeiras N imagens (ordem do DOM) chamam `decode()` após load;
   * as demais evitam custo serializado em export com dezenas de avatares.
   */
  maxImagesToDecode?: number;
  /** Timeout mais curto por `<img>` além de `maxImagesToDecode` (default 500ms). */
  tailImageTimeoutMs?: number;
};

export type WaitForImagesResult = {
  failedSrcs: string[];
};

function imgSrc(img: HTMLImageElement): string {
  return (img.currentSrc || img.src || "").trim();
}

export async function waitForImages(
  container: HTMLElement,
  options: WaitForImagesOptions = {}
): Promise<WaitForImagesResult> {
  const timeoutMs = options.timeoutMs ?? 4000;
  const maxDecode = options.maxImagesToDecode ?? Number.POSITIVE_INFINITY;
  const tailTimeout = options.tailImageTimeoutMs ?? 500;
  const imgs = [...container.querySelectorAll("img")];
  const failedSrcs: string[] = [];

  const markFailed = (img: HTMLImageElement) => {
    const s = imgSrc(img);
    if (s && !failedSrcs.includes(s)) failedSrcs.push(s);
  };

  const settleOne = async (img: HTMLImageElement, index: number): Promise<void> => {
    const decodeThis = index < maxDecode;
    const perImgTimeout = decodeThis ? timeoutMs : Math.min(timeoutMs, tailTimeout);

    if (img.complete) {
      if (img.naturalWidth > 0) {
        if (decodeThis && typeof img.decode === "function") {
          await img.decode().catch(() => undefined);
        }
        return;
      }
      markFailed(img);
      return;
    }

    await new Promise<void>((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        img.removeEventListener("load", onLoad);
        img.removeEventListener("error", onError);
        resolve();
      };

      const onLoad = () => {
        if (img.naturalWidth === 0) markFailed(img);
        else if (decodeThis && typeof img.decode === "function") {
          void img.decode().catch(() => undefined);
        }
        finish();
      };

      const onError = () => {
        markFailed(img);
        finish();
      };

      const timer = window.setTimeout(() => {
        if (img.naturalWidth === 0 || !img.complete) markFailed(img);
        finish();
      }, perImgTimeout);

      img.addEventListener("load", onLoad, { once: true });
      img.addEventListener("error", onError, { once: true });
    });
  };

  await Promise.all(imgs.map((img, i) => settleOne(img, i)));
  return { failedSrcs };
}
