import path from "path";
import fs from "fs";
import os from "os";
import { fileURLToPath } from "url";
import type { ISlide } from "pptx-automizer";
import type { ShapeModificationCallback } from "pptx-automizer";
import { Automizer, ModifyTextHelper, ModifyImageHelper } from "pptx-automizer";
import { safeTruncateMeta, stripArtifactsInJsZip } from "./sanitizeTemplateArtifacts.js";
import { assertValidPngForPpt } from "./pngMeta.js";

export { PptImageValidationError } from "./pngMeta.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const TEMPLATE_FILENAME = "brq-modelo-2026.pptx";
const TEMPLATE_LABEL = "brq";
const TEMPLATE_DIR = path.resolve(__dirname, "../../assets/templates");

const CAPA_PLACEHOLDERS = ["CAPA_TITLE", "CAPA_SUBTITLE", "CAPA_DATE"] as const;
const CON_PLACEHOLDERS = ["CON_TITLE", "CON_SUBTITLE", "CON_META", "CON_IMG"] as const;

export type PptPage =
  | {
      kind: "manager_overview";
      title: string;
      subtitle: string;
      meta: string;
      pngBase64: string;
    }
  | {
      kind: "coordinator";
      title: string;
      subtitle: string;
      meta: string;
      pngBase64: string;
      coordinatorName: string;
    };

export type PptGeneratePayload = {
  title?: string;
  subtitle?: string;
  date?: string;
  meta?: string;
  rootName?: string;
  rootEmail?: string;
  snapshotId?: string;
  generatedAt?: string;
  stats?: { people?: number; edges?: number };
  orgPngBase64?: string;
  chartPngBase64?: string;
  template?: string;
  /** Se definido e não vazio, gera capa + um slide de conteúdo por item (clone do slide 2 do template). */
  pages?: PptPage[];
};

type PlaceholderInfo = {
  slide1: Set<string>;
  slide2: Set<string>;
  conImgExists: boolean;
};

function buildPlaceholderInfo(
  elementByName: (tpl: string, slideNum: number, name: string) => { name: string } | undefined
): PlaceholderInfo {
  const slide1 = new Set<string>();
  const slide2 = new Set<string>();
  for (const name of CAPA_PLACEHOLDERS) {
    if (elementByName(TEMPLATE_LABEL, 1, name)) slide1.add(name);
  }
  for (const name of CON_PLACEHOLDERS) {
    if (elementByName(TEMPLATE_LABEL, 2, name)) slide2.add(name);
  }
  return {
    slide1,
    slide2,
    conImgExists: slide2.has("CON_IMG"),
  };
}

function safeSetText(
  slide: ISlide,
  selector: string,
  text: string,
  exists: boolean,
  slideNum: number,
  warnings: string[]
): void {
  if (!exists) {
    const msg = `Placeholder slide ${slideNum}: ${selector} não encontrado`;
    warnings.push(msg);
    console.warn(`[PPT] ${msg}`);
    return;
  }
  try {
    const mod = ModifyTextHelper.setText(text ?? "") as ShapeModificationCallback;
    slide.modifyElement(selector, [mod]);
  } catch (err) {
    const msg = `Falha ao preencher slide ${slideNum} ${selector}`;
    warnings.push(msg);
    console.warn(`[PPT] ${msg}`, err);
  }
}

function safeSetImage(
  slide: ISlide,
  selector: string,
  imageFilename: string,
  exists: boolean,
  slideNum: number,
  warnings: string[]
): void {
  if (!exists) {
    const msg = `Placeholder slide ${slideNum}: ${selector} não encontrado`;
    warnings.push(msg);
    console.warn(`[PPT] ${msg}`);
    return;
  }
  try {
    const mod = ModifyImageHelper.setRelationTarget(imageFilename) as ShapeModificationCallback;
    slide.modifyElement(selector, [mod]);
  } catch (err) {
    const msg = `Falha ao definir imagem slide ${slideNum} ${selector}`;
    warnings.push(msg);
    console.warn(`[PPT] ${msg}`, err);
  }
}

/**
 * Fallback: add chart image in default area (center) when CON_IMG does not exist.
 */
function fallbackAddChartImage(slide: ISlide, imagePath: string): void {
  try {
    slide.generate((pgenSlide) => {
      pgenSlide.addImage({
        path: imagePath,
        x: 0.5,
        y: 1.2,
        w: 9,
        h: 5.2,
      });
    }, "OrgChartFallback");
  } catch (err) {
    console.warn("[PPT] fallback add image failed", err);
  }
}

export type GeneratePptResult = {
  buffer: Buffer;
  warnings: string[];
};

function decodeDataUrlPngToBuffer(data: string): Buffer {
  const base64 = data.replace(/^data:image\/png;base64,/, "").trim();
  return Buffer.from(base64, "base64");
}

/**
 * Generate a .pptx buffer from the BRQ template and payload.
 * Template must exist at server/assets/templates/brq-modelo-2026.pptx
 * If a placeholder is missing, adds to warnings and continues (no crash).
 * `pages` (v2): capa + um slide por item; sem `pages`: fluxo legado (1 slide de conteúdo).
 */
export async function generatePptFromTemplate(payload: PptGeneratePayload): Promise<GeneratePptResult> {
  const templatePath = path.join(TEMPLATE_DIR, TEMPLATE_FILENAME);
  if (!fs.existsSync(templatePath)) {
    throw new Error(
      `Template não encontrado: ${templatePath}. Coloque brq-modelo-2026.pptx em server/assets/templates/ (veja README na pasta).`
    );
  }

  const title = payload.title ?? "Org Studio — Organograma";
  const subtitle = payload.subtitle ?? "Snapshot Microsoft Graph";
  const dateLabel =
    typeof payload.date === "string" && payload.date.trim()
      ? payload.date.trim()
      : formatDateForPpt(payload.generatedAt ?? payload.date ?? new Date().toISOString());

  const pages = Array.isArray(payload.pages) && payload.pages.length > 0 ? payload.pages : null;

  const outputDir = fs.mkdtempSync(path.join(os.tmpdir(), "org-studio-ppt-out-"));
  try {
    if (pages) {
      return await generatePptV2({
        payload,
        pages,
        title,
        subtitle,
        dateLabel,
        outputDir,
      });
    }
    return await generatePptLegacy({
      payload,
      title,
      subtitle,
      dateLabel,
      outputDir,
    });
  } finally {
    try {
      fs.rmSync(outputDir, { recursive: true });
    } catch {
      /* ignore */
    }
  }
}

async function generatePptLegacy(params: {
  payload: PptGeneratePayload;
  title: string;
  subtitle: string;
  dateLabel: string;
  outputDir: string;
}): Promise<GeneratePptResult> {
  const { payload, title, subtitle, dateLabel, outputDir } = params;

  const metaText = safeTruncateMeta(
    typeof payload.meta === "string" && payload.meta.trim()
      ? payload.meta.trim()
      : buildDefaultMeta(payload),
    280
  );

  const pngBase64 = payload.chartPngBase64 ?? payload.orgPngBase64;
  let mediaDir: string | undefined;
  let orgImageFilename: string | undefined;
  let imagePathForFallback: string | undefined;

  try {
    if (pngBase64) {
      const buf = decodeDataUrlPngToBuffer(pngBase64);
      assertValidPngForPpt(buf, "chartPngBase64");
      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "org-studio-ppt-"));
      mediaDir = tmpDir;
      orgImageFilename = "org-chart.png";
      const fullPath = path.join(tmpDir, orgImageFilename);
      fs.writeFileSync(fullPath, buf);
      imagePathForFallback = fullPath;
    }

    const automizer = new Automizer({
      templateDir: TEMPLATE_DIR,
      outputDir,
      removeExistingSlides: true,
      verbosity: 0,
      ...(mediaDir && { mediaDir }),
    });

    let pres = automizer.loadRoot(TEMPLATE_FILENAME).load(TEMPLATE_FILENAME, TEMPLATE_LABEL);
    if (orgImageFilename && mediaDir) {
      pres = pres.loadMedia(orgImageFilename, mediaDir);
    }

    const info = await pres.getInfo();
    const placeholders = buildPlaceholderInfo(
      (tpl, slideNum, name) => info.elementByName(tpl, slideNum, name) ?? undefined
    );

    const warnings: string[] = [];

    pres = pres.addSlide(TEMPLATE_LABEL, 1, (slide: ISlide) => {
      safeSetText(slide, "CAPA_TITLE", title, placeholders.slide1.has("CAPA_TITLE"), 1, warnings);
      safeSetText(slide, "CAPA_SUBTITLE", subtitle, placeholders.slide1.has("CAPA_SUBTITLE"), 1, warnings);
      safeSetText(slide, "CAPA_DATE", dateLabel, placeholders.slide1.has("CAPA_DATE"), 1, warnings);
    });

    pres = pres.addSlide(TEMPLATE_LABEL, 2, (slide: ISlide) => {
      safeSetText(slide, "CON_TITLE", title, placeholders.slide2.has("CON_TITLE"), 2, warnings);
      safeSetText(slide, "CON_SUBTITLE", subtitle, placeholders.slide2.has("CON_SUBTITLE"), 2, warnings);
      safeSetText(slide, "CON_META", metaText, placeholders.slide2.has("CON_META"), 2, warnings);
      if (orgImageFilename) {
        if (placeholders.conImgExists) {
          safeSetImage(slide, "CON_IMG", orgImageFilename, true, 2, warnings);
        } else if (imagePathForFallback) {
          warnings.push("Placeholder slide 2: CON_IMG não encontrado; usando área padrão");
          console.warn("[PPT] missing placeholder slide 2 selector: CON_IMG, using fallback image area");
          fallbackAddChartImage(slide, imagePathForFallback);
        }
      }
    });

    const jszip = await pres.getJSZip();
    const stripResult = await stripArtifactsInJsZip(jszip);
    if (stripResult.removed.length > 0) {
      warnings.push(
        `Template: removidos ${stripResult.removed.length} trecho(s) de texto residual (slides/layouts/masters).`
      );
    }
    warnings.push(...stripResult.warnings);
    const buffer = (await jszip.generateAsync({ type: "nodebuffer" })) as Buffer;
    return { buffer, warnings };
  } finally {
    if (mediaDir) {
      try {
        fs.rmSync(mediaDir, { recursive: true });
      } catch {
        /* ignore */
      }
    }
  }
}

async function generatePptV2(params: {
  payload: PptGeneratePayload;
  pages: PptPage[];
  title: string;
  subtitle: string;
  dateLabel: string;
  outputDir: string;
}): Promise<GeneratePptResult> {
  const { pages, title, subtitle, dateLabel, outputDir } = params;

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "org-studio-ppt-"));
  const mediaDir = tmpDir;

  const filenames: string[] = [];
  for (let i = 0; i < pages.length; i++) {
    const page = pages[i]!;
    const buf = decodeDataUrlPngToBuffer(page.pngBase64);
    assertValidPngForPpt(buf, `pages[${i}]`);
    const name = `org-page-${i}.png`;
    filenames.push(name);
    fs.writeFileSync(path.join(mediaDir, name), buf);
  }

  const automizer = new Automizer({
    templateDir: TEMPLATE_DIR,
    outputDir,
    removeExistingSlides: true,
    verbosity: 0,
    mediaDir,
  });

  let pres = automizer.loadRoot(TEMPLATE_FILENAME).load(TEMPLATE_FILENAME, TEMPLATE_LABEL);
  pres = pres.loadMedia(filenames, mediaDir);

  const info = await pres.getInfo();
  const placeholders = buildPlaceholderInfo(
    (tpl, slideNum, name) => info.elementByName(tpl, slideNum, name) ?? undefined
  );

  const warnings: string[] = [];

  pres = pres.addSlide(TEMPLATE_LABEL, 1, (slide: ISlide) => {
    safeSetText(slide, "CAPA_TITLE", title, placeholders.slide1.has("CAPA_TITLE"), 1, warnings);
    safeSetText(slide, "CAPA_SUBTITLE", subtitle, placeholders.slide1.has("CAPA_SUBTITLE"), 1, warnings);
    safeSetText(slide, "CAPA_DATE", dateLabel, placeholders.slide1.has("CAPA_DATE"), 1, warnings);
  });

  for (let i = 0; i < pages.length; i++) {
    const page = pages[i]!;
    const slideNum = 2 + i;
    const metaTruncated = safeTruncateMeta(page.meta.trim(), 280);
    const conTitle = page.title.trim() || title;
    const conSubtitle = page.subtitle.trim() || subtitle;

    const imageFile = filenames[i]!;

    pres = pres.addSlide(TEMPLATE_LABEL, 2, (slide: ISlide) => {
      safeSetText(slide, "CON_TITLE", conTitle, placeholders.slide2.has("CON_TITLE"), slideNum, warnings);
      safeSetText(
        slide,
        "CON_SUBTITLE",
        conSubtitle,
        placeholders.slide2.has("CON_SUBTITLE"),
        slideNum,
        warnings
      );
      safeSetText(slide, "CON_META", metaTruncated, placeholders.slide2.has("CON_META"), slideNum, warnings);
      if (placeholders.conImgExists) {
        safeSetImage(slide, "CON_IMG", imageFile, true, slideNum, warnings);
      } else {
        const full = path.join(mediaDir, imageFile);
        warnings.push(`Placeholder slide ${slideNum}: CON_IMG não encontrado; usando área padrão`);
        fallbackAddChartImage(slide, full);
      }
    });
  }

  const jszip = await pres.getJSZip();
  const stripResult = await stripArtifactsInJsZip(jszip);
  if (stripResult.removed.length > 0) {
    warnings.push(
      `Template: removidos ${stripResult.removed.length} trecho(s) de texto residual (slides/layouts/masters).`
    );
  }
  warnings.push(...stripResult.warnings);
  const buffer = (await jszip.generateAsync({ type: "nodebuffer" })) as Buffer;

  try {
    fs.rmSync(mediaDir, { recursive: true });
  } catch {
    /* ignore */
  }

  return { buffer, warnings };
}

function buildDefaultMeta(p: PptGeneratePayload): string {
  const rootName = p.rootName ?? "";
  const rootEmail = p.rootEmail ?? "";
  const snapshotId = p.snapshotId ?? "";
  const stats = p.stats ?? {};
  const people = stats.people ?? 0;
  const edges = stats.edges ?? 0;
  return [rootEmail && `Root: ${rootName || rootEmail}`, snapshotId && `Snapshot: ${snapshotId}`, `Pessoas: ${people}`, `Relações: ${edges}`]
    .filter(Boolean)
    .join("  •  ");
}

function formatDateForPpt(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" });
  } catch {
    return iso.slice(0, 10);
  }
}
