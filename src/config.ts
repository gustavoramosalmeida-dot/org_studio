/**
 * Base URL do backend (sem barra final). Chamadas usam `${GRAPH_BACKEND_URL}/api/...`.
 *
 * - **Padrão (variável omitida ou vazia):** string vazia → mesma origem do browser, caminhos **`/api/...`**.
 *   - Em **dev** (`vite`): o proxy em `vite.config.ts` encaminha `/api` para o backend local.
 *   - Em **produção** (ex.: EC2 + Nginx): o proxy do servidor encaminha `/api` para o Node — **não** use
 *     `localhost` no build; o browser só fala com a origem do site.
 * - **`VITE_GRAPH_BACKEND_URL`:** defina só se precisar de **cross-origin** explícito (ex.: frontend num
 *   host e API noutro). Ex.: `http://localhost:8787` ou URL de staging.
 */
function resolveGraphBackendUrl(): string {
  const raw =
    typeof import.meta !== "undefined" ? import.meta.env?.VITE_GRAPH_BACKEND_URL : undefined;
  if (typeof raw === "string" && raw.trim() !== "") {
    return raw.replace(/\/$/, "");
  }
  return "";
}

export const GRAPH_BACKEND_URL = resolveGraphBackendUrl();
