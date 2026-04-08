/**
 * Snapshot format consumed by Org Studio frontend.
 * Matches src/domain/snapshot/schema.ts contract.
 */
export type Person = {
  id: string;
  displayName: string;
  jobTitle?: string;
  department?: string;
  mail?: string;
  userPrincipalName?: string;
};

export type Snapshot = {
  snapshotId: string;
  rootId: string;
  peopleById: Record<string, Person>;
  baselineManagerById: Record<string, string | null>;
};
