import { createGraphClient, getGraphAccessToken } from "./client.js";
import type { Person, Snapshot } from "../types/snapshot.js";

const SELECT =
  "id,displayName,jobTitle,department,mail,userPrincipalName";

function optTrim(s: unknown): string | undefined {
  if (s == null) return undefined;
  const t = String(s).trim();
  return t || undefined;
}

function toPerson(raw: Record<string, unknown>): Person {
  return {
    id: String(raw.id ?? ""),
    displayName: String(raw.displayName ?? ""),
    jobTitle: raw.jobTitle != null ? String(raw.jobTitle) : undefined,
    department: raw.department != null ? String(raw.department) : undefined,
    mail: optTrim(raw.mail),
    userPrincipalName: optTrim(raw.userPrincipalName),
  };
}

/**
 * Find user by mail or userPrincipalName.
 */
async function getUserByEmail(
  client: ReturnType<typeof createGraphClient>,
  email: string
): Promise<Person | null> {
  const escaped = email.replace(/'/g, "''");
  const filter = `(mail eq '${escaped}' or userPrincipalName eq '${escaped}')`;
  const res = await client
    .api("/users")
    .filter(filter)
    .select(SELECT)
    .top(1)
    .get();
  const value = (res.value as Record<string, unknown>[] | undefined)?.[0];
  if (!value) return null;
  return toPerson(value);
}

/**
 * Fetch all direct reports for a user (paginated via @odata.nextLink).
 */
async function getDirectReports(
  client: ReturnType<typeof createGraphClient>,
  userId: string
): Promise<Person[]> {
  const list: Person[] = [];
  let url: string | null = `/users/${userId}/directReports?$select=${SELECT}`;

  while (url) {
    if (url.startsWith("http")) {
      const token = await getGraphAccessToken();
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        if (res.status === 401) {
          throw new Error("GRAPH_401");
        }
        const text = await res.text();
        throw new Error(`Graph directReports: ${res.status} ${text}`);
      }
      const data = (await res.json()) as {
        value?: Record<string, unknown>[];
        "@odata.nextLink"?: string;
      };
      const value = data.value ?? [];
      for (const item of value) list.push(toPerson(item));
      url = data["@odata.nextLink"] ?? null;
    } else {
      const res = await client.api(url).get();
      const value = (res.value as Record<string, unknown>[]) ?? [];
      for (const item of value) list.push(toPerson(item));
      url = (res as { "@odata.nextLink"?: string })["@odata.nextLink"] ?? null;
    }
  }
  return list;
}

/**
 * Build org snapshot via BFS using directReports. Root is found by email/UPN.
 * Stops when total people reach max; logs a warning if capped.
 */
export async function fetchOrgSnapshot(
  rootEmail: string,
  max: number
): Promise<Snapshot> {
  const client = createGraphClient();
  const root = await getUserByEmail(client, rootEmail.trim());
  if (!root) {
    throw new Error("ROOT_NOT_FOUND");
  }

  const snapshotId = `graph-${Date.now()}`;
  const peopleById: Record<string, Person> = {};
  const baselineManagerById: Record<string, string | null> = {};

  peopleById[root.id] = root;
  baselineManagerById[root.id] = null;

  const queue: string[] = [root.id];
  const visited = new Set<string>([root.id]);

  while (queue.length > 0 && Object.keys(peopleById).length < max) {
    const parentId = queue.shift()!;
    const reports = await getDirectReports(client, parentId);

    for (const report of reports) {
      if (visited.has(report.id)) continue;
      if (Object.keys(peopleById).length >= max) break;
      visited.add(report.id);
      peopleById[report.id] = report;
      baselineManagerById[report.id] = parentId;
      queue.push(report.id);
    }
  }

  if (Object.keys(peopleById).length >= max && queue.length > 0) {
    console.warn(
      `[fetchOrgSnapshot] Capped at ${max} people; ${queue.length} remaining in queue.`
    );
  }

  return {
    snapshotId,
    rootId: root.id,
    peopleById,
    baselineManagerById,
  };
}
