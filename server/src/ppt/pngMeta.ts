/**
 * PNG dimensions from IHDR (no external deps).
 * Layout: 8-byte signature, then chunks: 4-byte length BE, 4-byte type, data, 4-byte CRC.
 */

export const PPT_PNG_MIN_BYTES = 10_000;
export const PPT_PNG_MIN_WIDTH = 200;
export const PPT_PNG_MIN_HEIGHT = 200;

export class PptImageValidationError extends Error {
  readonly code = "PPT_IMAGE_INVALID" as const;

  constructor(public readonly detail: string) {
    super("Imagem do organograma inválida; tente novamente.");
    this.name = "PptImageValidationError";
  }
}

export function getPngSize(buf: Buffer): { width: number; height: number } | null {
  if (buf.length < 24) return null;
  if (
    buf[0] !== 0x89 ||
    buf[1] !== 0x50 ||
    buf[2] !== 0x4e ||
    buf[3] !== 0x47 ||
    buf[4] !== 0x0d ||
    buf[5] !== 0x0a ||
    buf[6] !== 0x1a ||
    buf[7] !== 0x0a
  ) {
    return null;
  }
  let offset = 8;
  while (offset + 12 <= buf.length) {
    const len = buf.readUInt32BE(offset);
    const type = buf.subarray(offset + 4, offset + 8).toString("ascii");
    const dataStart = offset + 8;
    if (type === "IHDR" && len >= 13 && dataStart + 13 <= buf.length) {
      const width = buf.readUInt32BE(dataStart);
      const height = buf.readUInt32BE(dataStart + 4);
      if (width > 0 && height > 0 && width < 0x7fff_ffff && height < 0x7fff_ffff) {
        return { width, height };
      }
      return null;
    }
    const chunkTotal = 12 + len;
    if (chunkTotal <= 0 || offset + chunkTotal > buf.length) return null;
    offset += chunkTotal;
  }
  return null;
}

export function assertValidPngForPpt(buf: Buffer, context?: string): void {
  const ctx = context ? ` (${context})` : "";
  if (buf.length < PPT_PNG_MIN_BYTES) {
    throw new PptImageValidationError(`PNG muito pequeno (${buf.length} bytes)${ctx}`);
  }
  const size = getPngSize(buf);
  if (!size) {
    throw new PptImageValidationError(`PNG inválido ou corrompido${ctx}`);
  }
  if (size.width < PPT_PNG_MIN_WIDTH || size.height < PPT_PNG_MIN_HEIGHT) {
    throw new PptImageValidationError(
      `PNG pequeno demais (${size.width}×${size.height}px)${ctx}`
    );
  }
}
