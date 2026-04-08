import { Router, Request, Response } from "express";
import { generatePptFromTemplate, type PptGeneratePayload } from "../ppt/generatePpt.js";

const router = Router();

const DEFAULT_TITLE = "Org Studio — Organograma";
const DEFAULT_SUBTITLE = "Snapshot Microsoft Graph";

/** Build download filename: org-YYYYMMDD-HHMM.pptx */
function buildFilename(now: Date): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  const h = String(now.getHours()).padStart(2, "0");
  const min = String(now.getMinutes()).padStart(2, "0");
  return `org-${y}${m}${d}-${h}${min}.pptx`;
}

router.post("/generate", async (req: Request, res: Response) => {
  try {
    const body = req.body as Record<string, unknown>;
    if (!body || typeof body !== "object") {
      res.status(400).json({ error: "Body must be a JSON object" });
      return;
    }

    const generatedAt = typeof body.generatedAt === "string" ? body.generatedAt : new Date().toISOString();
    const payload: PptGeneratePayload = {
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
    };

    const { buffer, warnings } = await generatePptFromTemplate(payload);
    const filename = buildFilename(new Date());

    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.presentationml.presentation");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    if (warnings.length > 0) {
      res.setHeader("X-Ppt-Warnings", Buffer.from(JSON.stringify(warnings), "utf8").toString("base64"));
    }
    res.send(buffer);
  } catch (err) {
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

export default router;
