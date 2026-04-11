import { Router, type Request, type Response } from "express";
import { fetchUserPhotoWithFallback } from "../graph/photo.js";
import { graphTokenExpiredUserHint, isGraphConfigured } from "../graph/auth.js";
import { AzureCliGraphAuthError } from "../graph/graphTokenProvider.js";
import { getPhotoIdentityType, isValidPhotoIdentity } from "../graph/photoIdentity.js";

const router = Router();

/** Permitir apenas tamanhos conhecidos do Graph (ex.: 48x48, 96x96, 240x240). */
const SIZE_REGEX = /^\d{2,4}x\d{2,4}$/;

function safeDecodeIdParam(p: string): string {
  const t = p.trim();
  if (!t) return "";
  try {
    return decodeURIComponent(t);
  } catch {
    return t;
  }
}

function truncate(s: string, max: number): string {
  if (s.length <= max) return s;
  return s.slice(0, Math.max(0, max - 1)) + "…";
}

/** Valor bruto de `req.query.size` (para log; pode ser inválido antes da normalização). */
function qSizeFromQuery(req: Request): string {
  const s = req.query.size;
  if (typeof s === "string") return s;
  if (Array.isArray(s) && s[0] != null) return String(s[0]);
  return "";
}

function parsePhotoTraceQuery(req: Request): {
  src: "ui" | "export" | "unknown";
  slide?: string;
  who?: string;
} {
  const raw = req.query.src;
  const src = raw === "ui" || raw === "export" ? raw : "unknown";
  const slide =
    typeof req.query.slide === "string" && req.query.slide.trim() ? req.query.slide.trim() : undefined;
  const who =
    typeof req.query.who === "string" && req.query.who.trim() ? req.query.who.trim() : undefined;
  return { src, slide, who };
}

function logPhotoLine(parts: Record<string, string | number | boolean | undefined | null>): void {
  const segments: string[] = [];
  for (const [k, v] of Object.entries(parts)) {
    if (v === undefined || v === null || v === "") continue;
    const val = typeof v === "string" ? `"${v.replace(/"/g, '\\"')}"` : String(v);
    segments.push(`${k}=${val}`);
  }
  console.info(`[PHOTO] ${segments.join(" ")}`);
}

/**
 * GET /api/graph/users/:id/photo
 * query: size (opcional, ex. 96x96), src (ui|export), slide, who — para log apenas
 * Retorna imagem ou 204 No Content.
 */
router.get("/users/:id/photo", async (req: Request, res: Response) => {
  const reqId = req.reqId ?? "--------";
  const { src, slide, who } = parsePhotoTraceQuery(req);
  const qSize = qSizeFromQuery(req);
  const idParamRaw = String(req.params.id ?? "");
  const raw = safeDecodeIdParam(idParamRaw);
  const idParam = truncate(idParamRaw, 40);
  const decoded = truncate(raw, 60);

  const logBase = (): Record<string, string | number | boolean | undefined | null> => ({
    req: reqId,
    src,
    qSize: qSize || "-",
    id: idParam,
    dec: decoded,
    slide,
    who,
  });

  if (!raw) {
    logPhotoLine({
      ...logBase(),
      valid: false,
      type: "invalid",
      cache: "-",
      graph: "null",
      tried: "-",
      graphUrlPath: "-",
      ms: 0,
      bytes: 0,
      result: "invalid_identity",
    });
    res.status(204).end();
    return;
  }

  const valid = isValidPhotoIdentity(raw);
  const identityType = getPhotoIdentityType(raw);

  if (!valid) {
    logPhotoLine({
      ...logBase(),
      valid: false,
      type: identityType,
      cache: "-",
      graph: "null",
      tried: "-",
      graphUrlPath: "-",
      ms: 0,
      bytes: 0,
      result: "invalid_identity",
    });
    res.status(204).end();
    return;
  }

  const rawSize = (req.query.size as string) ?? "96x96";
  const size = SIZE_REGEX.test(rawSize) ? rawSize : "96x96";

  if (!isGraphConfigured()) {
    logPhotoLine({
      ...logBase(),
      valid: true,
      type: identityType,
      cache: "-",
      graph: "null",
      tried: "-",
      graphUrlPath: "-",
      ms: 0,
      bytes: 0,
      result: "no_photo",
      reason: "graph_not_configured",
    });
    res.status(503).json({
      error:
        "Graph not configured. Set GRAPH_ACCESS_TOKEN (manualtoken), GRAPH_AUTH_MODE=azure_cli with Azure CLI on the host, or TENANT_ID/CLIENT_ID.",
    });
    return;
  }

  try {
    const fetched = await fetchUserPhotoWithFallback(raw, size);
    const m = fetched.meta;
    const bytes = fetched.status === "photo" && fetched.buffer ? fetched.buffer.length : 0;
    const graphStr =
      m.graphStatus === null || m.graphStatus === undefined ? "null" : String(m.graphStatus);

    logPhotoLine({
      ...logBase(),
      valid: true,
      type: identityType,
      cache: m.cache,
      attempt: m.attempt,
      tried: m.tried,
      graphUrlPath: m.graphUrlPath,
      graph: graphStr,
      ms: m.durationMs,
      bytes,
      result: fetched.status === "photo" ? "photo" : "no_photo",
      errCode: m.errorCode,
    });

    if (fetched.status === "no_photo") {
      res.status(204).end();
      return;
    }
    res.setHeader("Content-Type", fetched.contentType ?? "image/jpeg");
    res.setHeader("Cache-Control", "private, max-age=21600");
    res.send(fetched.buffer!);
  } catch (err) {
    if (err instanceof AzureCliGraphAuthError) {
      logPhotoLine({
        ...logBase(),
        valid: true,
        type: identityType,
        cache: "-",
        graph: "null",
        tried: "-",
        graphUrlPath: "-",
        ms: 0,
        bytes: 0,
        result: "no_photo",
        reason: "azure_cli_auth",
      });
      res.status(503).json({ error: err.message });
      return;
    }
    const message = err instanceof Error ? err.message : String(err);
    logPhotoLine({
      ...logBase(),
      valid: true,
      type: identityType,
      cache: "-",
      graph: "null",
      tried: "-",
      graphUrlPath: "-",
      ms: 0,
      bytes: 0,
      result: "no_photo",
      reason: "exception",
      errDetail: truncate(message, 80),
    });
    if (message.includes("401") || (err as { statusCode?: number }).statusCode === 401) {
      res.status(401).json({
        error: graphTokenExpiredUserHint(),
      });
      return;
    }
    console.error("[GET /api/graph/users/:id/photo]", err);
    res.status(500).json({
      error: "Failed to fetch user photo",
      detail: process.env.NODE_ENV === "development" ? message : undefined,
    });
  }
});

export default router;
