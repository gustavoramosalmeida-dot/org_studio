import {
  Client,
  type AuthenticationProvider,
} from "@microsoft/microsoft-graph-client";
import {
  createGraphTokenProvider,
  type GraphTokenProvider,
} from "./graphTokenProvider.js";

const graphTokenProvider: GraphTokenProvider = createGraphTokenProvider();

const authProvider: AuthenticationProvider = {
  getAccessToken: async () => graphTokenProvider.getAccessToken(),
};

/**
 * Returns an access token for Microsoft Graph (snapshot pagination, photo fetch, etc.).
 * A origem do token depende de GRAPH_AUTH_MODE / MODE (manualtoken, azure_cli ou credential).
 */
export async function getGraphAccessToken(): Promise<string> {
  return graphTokenProvider.getAccessToken();
}

/**
 * Microsoft Graph SDK client; o token vem do GraphTokenProvider configurado.
 */
export function createGraphClient(): Client {
  return Client.initWithMiddleware({ authProvider });
}
