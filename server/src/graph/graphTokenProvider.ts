import { execFile } from "node:child_process";
import { platform } from "node:os";
import { promisify } from "node:util";

const isWin = platform() === "win32";
import {
  getCredential,
  getEffectiveGraphAuthMode,
  getManualAccessToken,
} from "./auth.js";

const execFileAsync = promisify(execFile);

const SCOPES = "https://graph.microsoft.com/.default";

/** Margin before JWT expiry to refresh (5 minutes). */
const AZURE_CLI_RENEW_MARGIN_MS = 5 * 60 * 1000;
/** If CLI does not return expiry, assume this TTL from fetch time. */
const AZURE_CLI_FALLBACK_TTL_MS = 10 * 60 * 1000;
/** Max once per interval for "reusing cache" info logs (avoids noise on /photo). */
const CACHE_REUSE_LOG_INTERVAL_MS = 30 * 1000;

const AZ_ARGS = [
  "account",
  "get-access-token",
  "--resource-type",
  "ms-graph",
  "-o",
  "json",
] as const;

export interface GraphTokenProvider {
  getAccessToken(): Promise<string>;
}

export class AzureCliGraphAuthError extends Error {
  override readonly name = "AzureCliGraphAuthError";
  constructor(message: string) {
    super(message);
  }
}

export class ManualTokenGraphTokenProvider implements GraphTokenProvider {
  getAccessToken(): Promise<string> {
    return Promise.resolve(getManualAccessToken());
  }
}

class CredentialGraphTokenProvider implements GraphTokenProvider {
  private readonly credential = getCredential();

  async getAccessToken(): Promise<string> {
    const token = await this.credential.getToken(SCOPES);
    if (!token?.token) throw new Error("Failed to get Graph access token");
    return token.token;
  }
}

type AzJson = {
  accessToken?: string;
  expiresOn?: string;
  expires_on?: number;
};

function parseAzExpires(json: AzJson, fetchedAt: number): number {
  if (typeof json.expires_on === "number" && Number.isFinite(json.expires_on)) {
    return json.expires_on * 1000;
  }
  if (json.expiresOn && typeof json.expiresOn === "string") {
    const d = Date.parse(json.expiresOn.replace(" ", "T"));
    if (!Number.isNaN(d)) return d;
  }
  return fetchedAt + AZURE_CLI_FALLBACK_TTL_MS;
}

function azExecutable(): string {
  const p = (process.env.AZURE_CLI_PATH ?? "").trim();
  return p || "az";
}

export class AzureCliGraphTokenProvider implements GraphTokenProvider {
  private cache: { token: string; expiresAtMs: number } | null = null;
  private lastCacheReuseLog = 0;

  async getAccessToken(): Promise<string> {
    const now = Date.now();
    if (this.cache) {
      const renewBy = this.cache.expiresAtMs - AZURE_CLI_RENEW_MARGIN_MS;
      if (now < renewBy) {
        const t = now;
        if (t - this.lastCacheReuseLog >= CACHE_REUSE_LOG_INTERVAL_MS) {
          this.lastCacheReuseLog = t;
          const mins = Math.max(0, Math.round((this.cache.expiresAtMs - now) / 60000));
          console.info(
            `[graph-token] Reusing in-memory cached Microsoft Graph token (valid ~${mins} more min)`
          );
        }
        return this.cache.token;
      }
    }

    const exe = azExecutable();
    let stdout: string;
    let stderr: string;
    try {
      const r = await execFileAsync(exe, [...AZ_ARGS], {
        maxBuffer: 2 * 1024 * 1024,
        timeout: 45_000,
        windowsHide: true,
        // Windows: without shell, spawn("az") often fails (EINVAL); shell resolves az.cmd on PATH.
        shell: isWin,
      });
      stdout = r.stdout?.toString() ?? "";
      stderr = r.stderr?.toString() ?? "";
    } catch (err) {
      const msg = formatAzExecFailure(err, exe);
      console.error("[graph-token] Failed to obtain Microsoft Graph token via Azure CLI on host");
      throw new AzureCliGraphAuthError(msg);
    }

    const trimmedErr = stderr.trim();
    if (trimmedErr && !/WARNING/i.test(trimmedErr)) {
      console.error(
        "[graph-token] Azure CLI stderr (non-fatal lines may appear):",
        truncateForLog(trimmedErr, 400)
      );
    }

    let json: AzJson;
    try {
      json = JSON.parse(stdout) as AzJson;
    } catch {
      console.error("[graph-token] Azure CLI returned non-JSON output");
      throw new AzureCliGraphAuthError(
        "Azure CLI returned invalid JSON. Ensure Azure CLI is installed and authenticated on this host (az login or service principal)."
      );
    }

    const token = typeof json.accessToken === "string" ? json.accessToken.trim() : "";
    if (!token) {
      console.error("[graph-token] Azure CLI JSON did not include accessToken");
      throw new AzureCliGraphAuthError(
        "Azure CLI did not return an access token. Authenticate on this host: az login, or use a service principal (az login --service-principal ...)."
      );
    }

    const fetchedAt = Date.now();
    const expiresAtMs = parseAzExpires(json, fetchedAt);
    this.cache = { token, expiresAtMs };
    this.lastCacheReuseLog = 0;
    console.info("[graph-token] Microsoft Graph token obtained successfully via Azure CLI");
    return token;
  }
}

function truncateForLog(s: string, max: number): string {
  if (s.length <= max) return s;
  return `${s.slice(0, max)}…`;
}

function formatAzExecFailure(err: unknown, exe: string): string {
  const e = err as { code?: string; message?: string; stderr?: Buffer; stdout?: Buffer };
  const stderr = e.stderr?.toString()?.trim() ?? "";
  const hint =
    "Host authentication failed: ensure Azure CLI is installed, on PATH (or set AZURE_CLI_PATH), and logged in (az login or service principal on this machine).";

  if (e.code === "ENOENT") {
    return `Azure CLI not found (${exe}). ${hint}`;
  }

  const tail = stderr ? truncateForLog(stderr, 500) : e.message ?? String(err);
  if (/not found|enoent/i.test(String(e.message))) {
    return `Azure CLI not found or not executable (${exe}). ${hint}`;
  }
  if (/login|authentication|refresh/i.test(tail)) {
    return `${hint} CLI output: ${tail}`;
  }
  return `${hint} Details: ${tail}`;
}

let singleton: GraphTokenProvider | null = null;

/**
 * Resolves the active provider from env (GRAPH_AUTH_MODE / MODE). Throws if GRAPH_AUTH_MODE is invalid.
 */
export function createGraphTokenProvider(): GraphTokenProvider {
  if (singleton) return singleton;
  const kind = getEffectiveGraphAuthMode();
  if (kind === "manualtoken") {
    singleton = new ManualTokenGraphTokenProvider();
  } else if (kind === "azure_cli") {
    singleton = new AzureCliGraphTokenProvider();
  } else {
    singleton = new CredentialGraphTokenProvider();
  }
  console.info(`[graph-token] Active Graph token provider: ${kind}`);
  return singleton;
}
