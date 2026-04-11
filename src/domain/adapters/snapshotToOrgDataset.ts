import type { OrgDataset, OrgPerson } from "../org/types.js";
import type { Person, Snapshot } from "../snapshot/schema.js";
import { resolvePhotoIdentityFromPerson } from "../../lib/photoIdentity.js";

function normStr(s: string | undefined): string | undefined {
  const t = typeof s === "string" ? s.trim() : "";
  return t || undefined;
}

/**
 * Converte Snapshot (protótipo) → OrgDataset (contrato).
 * peopleById → people[]; baselineManagerById → managerId; rootId → rootIds;
 * mail e UPN separados; `email` legado = UPN ?? mail; `photoIdentity` = UPN → mail → GUID.
 */
export function snapshotToOrgDataset(snapshot: Snapshot): OrgDataset {
  const people: OrgPerson[] = Object.entries(snapshot.peopleById).map(
    ([id, p]: [string, Person]) => {
      const mail = normStr(p.mail) ?? null;
      const userPrincipalName = normStr(p.userPrincipalName) ?? null;
      const email = userPrincipalName ?? mail ?? undefined;
      const photoIdentityRaw = resolvePhotoIdentityFromPerson(
        { userPrincipalName: userPrincipalName ?? undefined, mail: mail ?? undefined, id },
        id
      );
      const photoIdentity = photoIdentityRaw || undefined;
      return {
        id,
        displayName: p.displayName,
        jobTitle: p.jobTitle,
        department: p.department,
        mail,
        userPrincipalName,
        photoIdentity,
        email,
        managerId: (snapshot.baselineManagerById[id] as string | null | undefined) ?? null,
        isActive: true,
      };
    }
  );

  return {
    generatedAt: new Date().toISOString(),
    source: "microsoft-graph",
    rootIds: [snapshot.rootId],
    people,
    meta: { snapshotId: snapshot.snapshotId },
  };
}
