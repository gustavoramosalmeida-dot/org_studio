import "dotenv/config";
import express from "express";
import cors from "cors";
import { isGraphConfigured } from "./graph/auth.js";
import { fetchOrgSnapshot } from "./graph/fetchOrgSnapshot.js";
import pptRoutes from "./routes/ppt.js";
import graphRoutes from "./routes/graph.js";
import { requestIdMiddleware } from "./middleware/requestId.js";

const app = express();
const PORT = Number(process.env.PORT) || 8787;

// CORS: allow Vite dev origin
app.use(
  cors({
    origin:
      process.env.NODE_ENV === "production"
        ? undefined
        : ["http://localhost:5173", "http://127.0.0.1:5173"],
    optionsSuccessStatus: 200,
  })
);
app.use(express.json({ limit: "15mb" }));
app.use(express.urlencoded({ limit: "15mb", extended: true }));
app.use("/api", requestIdMiddleware);

app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});

/** Validação: modo de auth e se o token (manualtoken) está definido. Não expõe o token. */
app.get("/api/auth/status", (_req, res) => {
  const mode = (process.env.MODE ?? "device").toLowerCase();
  const tokenSet =
    mode === "manualtoken" && Boolean((process.env.GRAPH_ACCESS_TOKEN ?? "").trim());
  res.json({
    ok: true,
    mode,
    tokenSet: mode === "manualtoken" ? tokenSet : undefined,
  });
});

app.get("/api/org/snapshot", async (req, res) => {
  const rootEmail = req.query.rootEmail;
  const maxRaw = req.query.max;

  if (rootEmail == null || String(rootEmail).trim() === "") {
    res.status(400).json({ error: "Missing or empty rootEmail query parameter" });
    return;
  }

  let max = 500;
  if (maxRaw != null) {
    const n = Number(maxRaw);
    if (!Number.isFinite(n) || n < 1) {
      res.status(400).json({ error: "max must be a positive number" });
      return;
    }
    max = Math.min(Math.max(1, Math.floor(n)), 2000);
  }

  const mode = (process.env.MODE ?? "device").toLowerCase();
  if (mode === "manualtoken" && !(process.env.GRAPH_ACCESS_TOKEN ?? "").trim()) {
    res.status(500).json({
      error: "GRAPH_ACCESS_TOKEN não informado no .env",
    });
    return;
  }

  if (!isGraphConfigured()) {
    res.status(503).json({
      error:
        "Backend não configurado. Defina TENANT_ID e CLIENT_ID no .env do servidor (veja server/.env.example).",
    });
    return;
  }

  try {
    const snapshot = await fetchOrgSnapshot(String(rootEmail).trim(), max);
    res.json(snapshot);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const statusCode = (err as { statusCode?: number }).statusCode;
    if (message === "ROOT_NOT_FOUND") {
      res.status(404).json({ error: "Root user not found for the given email" });
      return;
    }
    if (message === "GRAPH_401" || statusCode === 401 || String(message).includes("401")) {
      res.status(401).json({
        error: "Token expirado ou inválido. Gere um novo no Graph Explorer (Access token).",
      });
      return;
    }
    console.error("[GET /api/org/snapshot]", err);
    res.status(500).json({
      error: "Failed to fetch org snapshot",
      detail: process.env.NODE_ENV === "development" ? message : undefined,
    });
  }
});

app.use("/api/ppt", pptRoutes);
app.use("/api/graph", graphRoutes);

app.listen(PORT, () => {
  const mode = (process.env.MODE ?? "device").toLowerCase();
  console.log(`Org Studio server listening on http://localhost:${PORT}`);
  console.log(`  Health: GET http://localhost:${PORT}/api/health`);
  console.log(
    `  Snapshot: GET http://localhost:${PORT}/api/org/snapshot?rootEmail=<email>&max=500`
  );
  console.log(`  PPT: POST http://localhost:${PORT}/api/ppt/generate`);
  console.log(`  PDF: POST http://localhost:${PORT}/api/ppt/generate-pdf`);
  console.log(`  Photo: GET http://localhost:${PORT}/api/graph/users/:id/photo?size=96x96`);
  if (mode === "manualtoken" && isGraphConfigured()) {
    const len = (process.env.GRAPH_ACCESS_TOKEN ?? "").length;
    console.log(`  [manualtoken] Token carregado (${len} caracteres). Pronto para Atualizar do Graph.`);
  }
  if (!isGraphConfigured()) {
    const m = (process.env.MODE ?? "device").toLowerCase();
    if (m === "manualtoken") {
      console.warn("  [AVISO] GRAPH_ACCESS_TOKEN não definido. Defina no .env para usar MODE=manualtoken.");
    } else {
      console.warn(
        "  [AVISO] TENANT_ID ou CLIENT_ID não definidos. Configure o .env (veja .env.example) para usar Atualizar do Graph."
      );
    }
  }
});
