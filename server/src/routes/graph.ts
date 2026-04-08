import { Router, type Request, type Response } from "express";
import { fetchUserPhotoWithFallback } from "../graph/photo.js";
import { isGraphConfigured } from "../graph/auth.js";

const router = Router();

/** Permitir apenas tamanhos conhecidos do Graph (ex.: 48x48, 96x96, 240x240). */
const SIZE_REGEX = /^\d{2,4}x\d{2,4}$/;

/**
 * GET /api/graph/users/:id/photo
 * query: size (opcional, ex. 96x96)
 * Retorna imagem ou 204 No Content.
 */
router.get("/users/:id/photo", async (req: Request, res: Response) => {
  const id = req.params.id;
  if (!id || id.trim() === "") {
    res.status(400).json({ error: "Missing user id" });
    return;
  }

  const rawSize = (req.query.size as string) ?? "96x96";
  const size = SIZE_REGEX.test(rawSize) ? rawSize : "96x96";

  if (!isGraphConfigured()) {
    res.status(503).json({
      error: "Graph not configured. Set GRAPH_ACCESS_TOKEN (manualtoken) or TENANT_ID/CLIENT_ID.",
    });
    return;
  }

  try {
    const result = await fetchUserPhotoWithFallback(id.trim(), size);
    if (!result) {
      res.status(204).end();
      return;
    }
    res.setHeader("Content-Type", result.contentType);
    res.setHeader("Cache-Control", "private, max-age=21600");
    res.send(result.buf);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (message.includes("401") || (err as { statusCode?: number }).statusCode === 401) {
      res.status(401).json({
        error: "Token expirado ou inválido. Gere um novo no Graph Explorer.",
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
