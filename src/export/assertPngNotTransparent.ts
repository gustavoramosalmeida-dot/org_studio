/**
 * Rejeita data URLs PNG que são quase totalmente transparentes (captura html-to-image fora do frame).
 */
const NON_TRANSPARENT_FLOOR = 0.005; // 0,5% dos pixels com alpha > 10

export class PngTransparentError extends Error {
  constructor() {
    super(
      "Captura gerou PNG transparente — verifique o exportRoot (posição/visibilidade) ou tente novamente."
    );
    this.name = "PngTransparentError";
  }
}

function sampleNonTransparentRatio(dataUrl: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const w = Math.min(img.naturalWidth, 512);
        const h = Math.min(img.naturalHeight, 512);
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(0);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const { data } = ctx.getImageData(0, 0, w, h);
        let nonT = 0;
        const total = w * h;
        for (let i = 0; i < data.length; i += 4) {
          const a = data[i + 3]!;
          if (a > 10) nonT++;
        }
        resolve(nonT / total);
      } catch (e) {
        reject(e);
      }
    };
    img.onerror = () => reject(new Error("Não foi possível decodificar o PNG da captura."));
    img.src = dataUrl;
  });
}

/** Lança {@link PngTransparentError} se a amostra for quase toda transparente. */
export async function assertPngNotTransparent(dataUrl: string): Promise<void> {
  if (!dataUrl.startsWith("data:image/png")) {
    return;
  }
  const ratio = await sampleNonTransparentRatio(dataUrl);
  if (ratio < NON_TRANSPARENT_FLOOR) {
    throw new PngTransparentError();
  }
}
