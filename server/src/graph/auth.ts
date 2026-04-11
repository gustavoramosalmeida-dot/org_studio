import {
  ClientSecretCredential,
  DeviceCodeCredential,
  type TokenCredential,
} from "@azure/identity";

const tenantId = process.env.TENANT_ID ?? "";
const clientId = process.env.CLIENT_ID ?? "";
const clientSecret = process.env.CLIENT_SECRET ?? "";
const mode = (process.env.MODE ?? "device").toLowerCase();
const graphAccessToken = (process.env.GRAPH_ACCESS_TOKEN ?? "").trim();

/** How the backend obtains Microsoft Graph access tokens. */
export type GraphAuthKind = "manualtoken" | "azure_cli" | "credential";

const ALLOWED_GRAPH_AUTH_MODE = new Set(["manualtoken", "azure_cli"]);

/** Quando definido, sobrescreve MODE para a origem do token Graph. */
let graphAuthOverride: GraphAuthKind | null = null;

(function validateGraphAuthModeAtLoad(): void {
  const raw = (process.env.GRAPH_AUTH_MODE ?? "").trim();
  if (!raw) return;
  const g = raw.toLowerCase();
  if (!ALLOWED_GRAPH_AUTH_MODE.has(g)) {
    throw new Error(
      `GRAPH_AUTH_MODE inválido: "${raw}". Use manualtoken ou azure_cli (ou omita para usar MODE com device/clientsecret).`
    );
  }
  graphAuthOverride = g === "manualtoken" ? "manualtoken" : "azure_cli";
})();

/**
 * Resolves token source: explicit GRAPH_AUTH_MODE wins; else MODE=manualtoken → manualtoken; else Azure Identity (device/clientsecret).
 */
export function getEffectiveGraphAuthMode(): GraphAuthKind {
  if (graphAuthOverride) return graphAuthOverride;
  if (mode === "manualtoken") return "manualtoken";
  return "credential";
}

/** True se o Graph está configurado para o modo atual (Graph pode ser usado). */
export function isGraphConfigured(): boolean {
  const k = getEffectiveGraphAuthMode();
  if (k === "manualtoken") return graphAccessToken.length > 0;
  if (k === "azure_cli") return true;
  return Boolean(tenantId && clientId);
}

/**
 * Token fixo para modo manualtoken. Lança se GRAPH_ACCESS_TOKEN estiver vazio.
 */
export function getManualAccessToken(): string {
  if (getEffectiveGraphAuthMode() !== "manualtoken") {
    throw new Error("getManualAccessToken só se aplica ao modo manualtoken");
  }
  if (!graphAccessToken) {
    throw new Error("GRAPH_ACCESS_TOKEN não informado no .env");
  }
  return graphAccessToken;
}

/**
 * Returns the credential for Microsoft Graph (device ou clientsecret). Não usar com manualtoken/azure_cli.
 */
export function getCredential(): TokenCredential {
  if (getEffectiveGraphAuthMode() !== "credential") {
    throw new Error(
      "getCredential() só se aplica quando o token vem de TENANT_ID/CLIENT_ID (MODE device ou clientsecret), não manualtoken/azure_cli"
    );
  }
  if (!tenantId || !clientId) {
    throw new Error("Missing TENANT_ID or CLIENT_ID in environment");
  }

  if (mode === "clientsecret") {
    if (!clientSecret) {
      throw new Error("MODE=clientsecret requires CLIENT_SECRET");
    }
    return new ClientSecretCredential(tenantId, clientId, clientSecret);
  }

  return new DeviceCodeCredential({
    tenantId,
    clientId,
    userPromptCallback: (info) => {
      console.log(info.message);
    },
  });
}

/** Mensagem curta para 401 ao cliente, conforme o modo de token. */
export function graphTokenExpiredUserHint(): string {
  const k = getEffectiveGraphAuthMode();
  if (k === "azure_cli") {
    return "Token expirado ou inválido. Verifique a autenticação da Azure CLI no servidor (ex.: az login ou service principal no host).";
  }
  if (k === "manualtoken") {
    return "Token expirado ou inválido. Gere um novo no Graph Explorer (Access token).";
  }
  return "Token expirado ou inválido. Verifique TENANT_ID/CLIENT_ID e o fluxo de login do app (MODE=device ou clientsecret).";
}
