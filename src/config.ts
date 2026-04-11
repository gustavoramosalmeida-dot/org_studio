/**
 * Base URL do backend (sem barra final). Chamadas usam `${GRAPH_BACKEND_URL}/api/...`.
 *
 * - **Dev (`vite`)**: padrão é string vazia → mesma origem que o app; o Vite faz **proxy** de `/api`
 *   para o servidor (evita imagens cross-origin e canvas “tainted” no `toPng` / PPT).
 * - Defina `VITE_GRAPH_BACKEND_URL` (ex.: `http://localhost:8787`) só se quiser falar direto com o
 *   backend, aceitando CORS/cross-origin nas capturas.
 * - **Build de produção**: sem variável, cai em `http://localhost:8787` (ajuste no deploy).
 */
function resolveGraphBackendUrl(): string {
  const raw =
    typeof import.meta !== "undefined" ? import.meta.env?.VITE_GRAPH_BACKEND_URL : undefined;
  if (typeof raw === "string" && raw.trim() !== "") {
    return raw.replace(/\/$/, "");
  }
  if (typeof import.meta !== "undefined" && import.meta.env?.DEV) {
    return "";
  }
  return "http://localhost:8787";
}

export const GRAPH_BACKEND_URL = resolveGraphBackendUrl();
