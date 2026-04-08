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

/** True se o Graph está configurado para o MODE atual (Graph pode ser usado). */
export function isGraphConfigured(): boolean {
  if (mode === "manualtoken") return graphAccessToken.length > 0;
  return Boolean(tenantId && clientId);
}

/**
 * Token fixo para MODE=manualtoken. Lança se MODE=manualtoken e GRAPH_ACCESS_TOKEN estiver vazio.
 */
export function getManualAccessToken(): string {
  if (mode !== "manualtoken") {
    throw new Error("getManualAccessToken only for MODE=manualtoken");
  }
  if (!graphAccessToken) {
    throw new Error("GRAPH_ACCESS_TOKEN não informado no .env");
  }
  return graphAccessToken;
}

/**
 * Returns the credential for Microsoft Graph based on MODE.
 * - device: DeviceCodeCredential (interactive, log once in terminal).
 * - clientsecret: ClientSecretCredential (unattended, for prod).
 * - manualtoken: não usa credential; use getManualAccessToken() no client.
 */
export function getCredential(): TokenCredential {
  if (mode === "manualtoken") {
    throw new Error("MODE=manualtoken does not use getCredential(); use getManualAccessToken()");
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

  // Default: device code flow (dev)
  return new DeviceCodeCredential({
    tenantId,
    clientId,
    userPromptCallback: (info) => {
      console.log(info.message);
    },
  });
}
