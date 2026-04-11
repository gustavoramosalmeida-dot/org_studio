import { Router, Request, Response } from "express";
import {
  generatePptFromTemplate,
  type PptGeneratePayload,
  type PptPage,
} from "../ppt/generatePpt.js";
import { PptImageValidationError } from "../ppt/pngMeta.js";
import { generatePdfFromPayload } from "../pdf/generatePdf.js";

const router = Router();

/** Build download filename: org-YYYYMMDD-HHMM.pptx */
function buildFilename(now: Date): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  const h = String(now.getHours()).padStart(2, "0");
  const min = String(now.getMinutes()).padStart(2, "0");
  return `org-${y}${m}${d}-${h}${min}.pptx`;
}

function buildPdfFilename(now: Date): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  const h = String(now.getHours()).padStart(2, "0");
  const min = String(now.getMinutes()).padStart(2, "0");
  return `org-${y}${m}${d}-${h}${min}.pdf`;
}

function parsePptPages(body: Record<string, unknown>): PptPage[] | undefined {
  if (!("pages" in body) || body.pages == null) return undefined;
  const arr = body.pages;
  if (!Array.isArray(arr)) {
    throw new Error("pages must be an array");
  }
  if (arr.length === 0) return undefined;

  const out: PptPage[] = [];
  for (let i = 0; i < arr.length; i++) {
    const item = arr[i];
    if (!item || typeof item !== "object") {
      throw new Error(`pages[${i}] must be an object`);
    }
    const o = item as Record<string, unknown>;
    const kind = o.kind;
    const title = typeof o.title === "string" ? o.title : "";
    const subtitle = typeof o.subtitle === "string" ? o.subtitle : "";
    const meta = typeof o.meta === "string" ? o.meta : "";
    const pngBase64 = typeof o.pngBase64 === "string" ? o.pngBase64 : "";
    if (!pngBase64.trim()) {
      throw new Error(`pages[${i}].pngBase64 is required`);
    }

    if (kind === "manager_overview") {
      out.push({ kind: "manager_overview", title, subtitle, meta, pngBase64 });
    } else if (kind === "coordinator") {
      const coordinatorName = typeof o.coordinatorName === "string" ? o.coordinatorName : "";
      out.push({
        kind: "coordinator",
        title,
        subtitle,
        meta,
        pngBase64,
        coordinatorName,
      });
    } else {
      throw new Error(`pages[${i}].kind must be manager_overview or coordinator`);
    }
  }
  return out;
}

function parsePptPayload(body: Record<string, unknown>, generatedAt: string): PptGeneratePayload {
  const DEFAULT_TITLE = "Org Studio — Organograma";
  const DEFAULT_SUBTITLE = "Snapshot Microsoft Graph";
  const pages = parsePptPages(body);
  return {
    title: typeof body.title === "string" ? body.title : DEFAULT_TITLE,
    subtitle: typeof body.subtitle === "string" ? body.subtitle : DEFAULT_SUBTITLE,
    date: typeof body.date === "string" ? body.date : undefined,
    meta: typeof body.meta === "string" ? body.meta : undefined,
    rootName: typeof body.rootName === "string" ? body.rootName : "",
    rootEmail: typeof body.rootEmail === "string" ? body.rootEmail : "",
    snapshotId: typeof body.snapshotId === "string" ? body.snapshotId : "",
    generatedAt,
    stats: body.stats && typeof body.stats === "object" ? (body.stats as PptGeneratePayload["stats"]) : {},
    orgPngBase64: typeof body.orgPngBase64 === "string" ? body.orgPngBase64 : undefined,
    chartPngBase64: typeof body.chartPngBase64 === "string" ? body.chartPngBase64 : undefined,
    template: typeof body.template === "string" ? body.template : undefined,
    ...(pages && pages.length > 0 ? { pages } : {}),
  };
}

router.post("/generate", async (req: Request, res: Response) => {
  try {
    const body = req.body as Record<string, unknown>;
    if (!body || typeof body !== "object") {
      res.status(400).json({ error: "Body must be a JSON object" });
      return;
    }

    const generatedAt = typeof body.generatedAt === "string" ? body.generatedAt : new Date().toISOString();
    let payload: PptGeneratePayload;
    try {
      payload = parsePptPayload(body, generatedAt);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      res.status(400).json({ error: msg });
      return;
    }

    const { buffer, warnings } = await generatePptFromTemplate(payload);
    const filename = buildFilename(new Date());

    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.presentationml.presentation");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    if (warnings.length > 0) {
      res.setHeader("X-Ppt-Warnings", Buffer.from(JSON.stringify(warnings), "utf8").toString("base64"));
    }
    res.send(buffer);
  } catch (err) {
    if (err instanceof PptImageValidationError) {
      res.status(422).json({
        error: err.message,
        detail: err.detail,
        hint:
          "Se o slide parecer vazio no PowerPoint, a captura no navegador pode ter gerado PNG quase transparente — refaça a exportação no Org Studio ou verifique o console (F12).",
      });
      return;
    }
    const message = err instanceof Error ? err.message : String(err);
    if (message.includes("Template não encontrado")) {
      res.status(503).json({ error: message });
      return;
    }
    console.error("[POST /api/ppt/generate]", err);
    res.status(500).json({
      error: "Falha ao gerar PPT",
      detail: process.env.NODE_ENV === "development" ? message : undefined,
    });
  }
});

router.post("/generate-pdf", async (req: Request, res: Response) => {
  try {
    const body = req.body as Record<string, unknown>;
    if (!body || typeof body !== "object") {
      res.status(400).json({ error: "Body must be a JSON object" });
      return;
    }

    const generatedAt = typeof body.generatedAt === "string" ? body.generatedAt : new Date().toISOString();
    const payload = parsePptPayload(body, generatedAt);

    const { buffer, warnings } = await generatePdfFromPayload(payload);
    const filename = buildPdfFilename(new Date());

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    if (warnings.length > 0) {
      res.setHeader("X-Pdf-Warnings", Buffer.from(JSON.stringify(warnings), "utf8").toString("base64"));
    }
    res.send(buffer);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("[POST /api/ppt/generate-pdf]", err);
    res.status(500).json({
      error: "Falha ao gerar PDF",
      detail: process.env.NODE_ENV === "development" ? message : undefined,
    });
  }
});

export default router;
