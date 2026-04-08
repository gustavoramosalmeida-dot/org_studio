import {
  Client,
  type AuthenticationProvider,
  type ClientOptions,
} from "@microsoft/microsoft-graph-client";
import { getCredential, getManualAccessToken } from "./auth.js";

const SCOPES = "https://graph.microsoft.com/.default";
const mode = (process.env.MODE ?? "device").toLowerCase();

function buildAuthProvider(): AuthenticationProvider {
  if (mode === "manualtoken") {
    return {
      getAccessToken: async () => getManualAccessToken(),
    };
  }
  const credential = getCredential();
  return {
    getAccessToken: async () => {
      const token = await credential.getToken(SCOPES);
      if (!token?.token) throw new Error("Failed to get Graph access token");
      return token.token;
    },
  };
}

/**
 * Returns a fresh access token for Microsoft Graph (e.g. for fetch(nextLink)).
 * Em MODE=manualtoken retorna GRAPH_ACCESS_TOKEN do .env.
 */
export async function getGraphAccessToken(): Promise<string> {
  if (mode === "manualtoken") return getManualAccessToken();
  const credential = getCredential();
  const token = await credential.getToken(SCOPES);
  if (!token?.token) throw new Error("Failed to get Graph access token");
  return token.token;
}

const authProvider = buildAuthProvider();

/**
 * Creates a Microsoft Graph client. Em MODE=manualtoken usa GRAPH_ACCESS_TOKEN; caso contrário usa credential (device/clientsecret).
 */
export function createGraphClient(): Client {
  return Client.initWithMiddleware({ authProvider });
}
