import type { OrgDataset, OrgPerson } from "../org/types.js";
import type { Person, Snapshot } from "../snapshot/schema.js";

/**
 * Converte Snapshot (protótipo) → OrgDataset (contrato).
 * peopleById → people[]; baselineManagerById → managerId; rootId → rootIds; email = mail ?? userPrincipalName.
 */
export function snapshotToOrgDataset(snapshot: Snapshot): OrgDataset {
  const people: OrgPerson[] = Object.entries(snapshot.peopleById).map(
    ([id, p]: [string, Person]) => ({
      id,
      displayName: p.displayName,
      jobTitle: p.jobTitle,
      department: p.department,
      email: p.mail ?? p.userPrincipalName ?? undefined,
      managerId: (snapshot.baselineManagerById[id] as string | null | undefined) ?? null,
      isActive: true,
    })
  );

  return {
    generatedAt: new Date().toISOString(),
    source: "microsoft-graph",
    rootIds: [snapshot.rootId],
    people,
    meta: { snapshotId: snapshot.snapshotId },
  };
}
