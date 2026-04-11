import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";
import type { PptGeneratePayload } from "../ppt/generatePpt.js";

const PAGE_W = 960;
const PAGE_H = 540;
const MARGIN = 40;

function buildDefaultMeta(payload: PptGeneratePayload): string {
  const rootName = payload.rootName ?? "";
  const rootEmail = payload.rootEmail ?? "";
  const snapshotId = payload.snapshotId ?? "";
  const stats = payload.stats ?? {};
  const people = stats.people ?? 0;
  const edges = stats.edges ?? 0;
  return [
    rootEmail && `Root: ${rootName || rootEmail}`,
    snapshotId && `Snapshot: ${snapshotId}`,
    `Pessoas: ${people}`,
    `Relações: ${edges}`,
  ]
    .filter(Boolean)
    .join("  •  ");
}

function formatDateForPdf(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" });
  } catch {
    return iso.slice(0, 10);
  }
}

function resolveTexts(payload: PptGeneratePayload): {
  title: string;
  subtitle: string;
  dateLabel: string;
  metaText: string;
} {
  const title = payload.title ?? "Org Studio — Organograma";
  const subtitle = payload.subtitle ?? "Snapshot Microsoft Graph";
  const dateLabel =
    typeof payload.date === "string" && payload.date.trim()
      ? payload.date.trim()
      : formatDateForPdf(payload.generatedAt ?? new Date().toISOString());
  const metaText =
    typeof payload.meta === "string" && payload.meta.trim()
      ? payload.meta.trim()
      : buildDefaultMeta(payload);
  return { title, subtitle, dateLabel, metaText };
}

/** Quebra texto em linhas que cabem em maxWidth (px) com a fonte/size dados. */
function wrapLines(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const paragraphs = text.split(/\n/);
  const out: string[] = [];
  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    let line = "";
    for (const w of words) {
      const next = line ? `${line} ${w}` : w;
      if (font.widthOfTextAtSize(next, size) <= maxWidth) {
        line = next;
      } else {
        if (line) out.push(line);
        line = w;
        while (font.widthOfTextAtSize(line, size) > maxWidth && line.length > 1) {
          let cut = line.length - 1;
          while (cut > 0 && font.widthOfTextAtSize(line.slice(0, cut), size) > maxWidth) cut--;
          out.push(line.slice(0, cut));
          line = line.slice(cut).trimStart();
        }
      }
    }
    if (line) out.push(line);
  }
  return out.length > 0 ? out : [""];
}

export async function generatePdfFromPayload(
  payload: PptGeneratePayload
): Promise<{ buffer: Buffer; warnings: string[] }> {
  const warnings: string[] = [];
  const { title, subtitle, dateLabel, metaText } = resolveTexts(payload);

  const pngBase64 = payload.chartPngBase64 ?? payload.orgPngBase64;
  let pngBuffer: Buffer | undefined;
  if (pngBase64) {
    const raw = pngBase64.replace(/^data:image\/png;base64,/, "");
    try {
      pngBuffer = Buffer.from(raw, "base64");
    } catch {
      warnings.push("Imagem base64 inválida; PDF sem PNG.");
    }
  } else {
    warnings.push("Sem imagem do organograma");
  }

  const pdfDoc = await PDFDocument.create();
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);

  // --- Página 1: capa ---
  const p1 = pdfDoc.addPage([PAGE_W, PAGE_H]);
  const titleSize = 28;
  const subSize = 18;
  const dateSize = 14;
  let y1 = PAGE_H - MARGIN - titleSize;
  const titleLines = wrapLines(title, fontBold, titleSize, PAGE_W - 2 * MARGIN);
  for (const tline of titleLines.slice(0, 4)) {
    p1.drawText(tline, {
      x: MARGIN,
      y: y1,
      size: titleSize,
      font: fontBold,
      color: rgb(0.1, 0.1, 0.15),
    });
    y1 -= titleSize + 8;
  }
  if (titleLines.length > 4) warnings.push("Título truncado na capa do PDF (muitas linhas).");
  y1 -= 8;
  const subLines = wrapLines(subtitle, font, subSize, PAGE_W - 2 * MARGIN);
  for (const sline of subLines.slice(0, 3)) {
    p1.drawText(sline, {
      x: MARGIN,
      y: y1,
      size: subSize,
      font,
      color: rgb(0.2, 0.2, 0.25),
    });
    y1 -= subSize + 6;
  }
  y1 -= 12;
  p1.drawText(dateLabel, {
    x: MARGIN,
    y: y1,
    size: dateSize,
    font,
    color: rgb(0.35, 0.35, 0.4),
  });

  // --- Página 2: header fixo + meta + imagem (contain + centralizar) ---
  const p2 = pdfDoc.addPage([PAGE_W, PAGE_H]);
  const headerLine = "Org Studio — Organograma";
  const headerSize = 14;
  const metaSize = 9;
  let baseline = PAGE_H - MARGIN - headerSize;
  p2.drawText(headerLine, {
    x: MARGIN,
    y: baseline,
    size: headerSize,
    font: fontBold,
    color: rgb(0.1, 0.1, 0.15),
  });
  baseline -= headerSize + 8;

  const metaLines = wrapLines(metaText, font, metaSize, PAGE_W - 2 * MARGIN);
  const maxMetaLines = 6;
  const linesToDraw = metaLines.slice(0, maxMetaLines);
  if (metaLines.length > maxMetaLines) {
    warnings.push("Meta truncada no PDF (muitas linhas).");
  }
  for (const line of linesToDraw) {
    p2.drawText(line, {
      x: MARGIN,
      y: baseline,
      size: metaSize,
      font,
      color: rgb(0.25, 0.25, 0.3),
    });
    baseline -= metaSize + 4;
  }
  baseline -= 12;

  // Região útil para a imagem: entre y=MARGIN (base) e y=baseline (abaixo do texto)
  const imageTopMax = baseline - 4;
  const imageBottomMin = MARGIN;
  const availW = PAGE_W - 2 * MARGIN;
  const availH = imageTopMax - imageBottomMin;

  if (pngBuffer && pngBuffer.length > 0 && availH > 20) {
    try {
      const image = await pdfDoc.embedPng(pngBuffer);
      const imgW = image.width;
      const imgH = image.height;
      const scale = Math.min(availW / imgW, availH / imgH);
      const drawW = imgW * scale;
      const drawH = imgH * scale;
      const xImg = MARGIN + (availW - drawW) / 2;
      const yImg = imageBottomMin + (availH - drawH) / 2;
      p2.drawImage(image, {
        x: xImg,
        y: yImg,
        width: drawW,
        height: drawH,
      });
    } catch (e) {
      warnings.push("Falha ao embutir PNG no PDF.");
      console.warn("[PDF] embedPng failed", e);
    }
  } else if (pngBuffer && pngBuffer.length > 0 && availH <= 20) {
    warnings.push("Área útil para imagem muito pequena no PDF.");
  }

  const bytes = await pdfDoc.save();
  return { buffer: Buffer.from(bytes), warnings };
}
