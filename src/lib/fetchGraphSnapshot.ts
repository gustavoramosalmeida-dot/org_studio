import { GRAPH_BACKEND_URL } from "../config.js";
import type { Snapshot } from "../domain/snapshot.js";

function friendlyMessage(res: Response, body: { error?: string; detail?: string } | null): string {
  const status = res.status;
  if (status === 400) return "Informe o email raiz.";
  if (status === 404) return "Usuário não encontrado no Graph.";
  if (status === 401 || status === 403) {
    return "Sem permissão no Graph. Verifique consent/escopos (Directory.Read.All / User.ReadBasic.All).";
  }
  if (status >= 500) return "Erro ao consultar Graph. Veja logs do servidor.";
  const msg = body?.error ?? body?.detail ?? res.statusText;
  return msg || `Erro ${status}`;
}

function isNetworkError(err: unknown): boolean {
  if (err instanceof TypeError && err.message === "Failed to fetch") return true;
  if (err instanceof Error && /fetch|network|connection/i.test(err.message)) return true;
  return false;
}

/**
 * Busca snapshot do organograma no backend (Microsoft Graph).
 * Lança Error com mensagem amigável em caso de 4xx/5xx ou falha de rede.
 */
export async function fetchGraphSnapshot(
  rootEmail: string,
  max = 500
): Promise<Snapshot> {
  const url = `${GRAPH_BACKEND_URL}/api/org/snapshot?rootEmail=${encodeURIComponent(rootEmail.trim())}&max=${max}`;
  let res: Response;
  try {
    res = await fetch(url);
  } catch (err) {
    if (isNetworkError(err)) {
      throw new Error(
        "Não foi possível conectar ao servidor. Confirme que o backend está em execução e que o proxy expõe /api (Vite em dev ou Nginx em produção)."
      );
    }
    throw err;
  }
  let body: { error?: string; detail?: string } | null = null;
  try {
    body = (await res.json()) as { error?: string; detail?: string };
  } catch {
    // body não é JSON
  }
  if (!res.ok) {
    throw new Error(friendlyMessage(res, body));
  }
  return body as unknown as Snapshot;
}
