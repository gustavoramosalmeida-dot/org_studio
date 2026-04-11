/**
 * Contrato do front — fonte-agnóstico.
 * Fonte da verdade é o Microsoft Graph, mas o front consome snapshot (JSON) com este contrato.
 */

export type OrgPerson = {
  id: string;
  displayName: string;
  /** Mail (Graph). */
  mail?: string | null;
  /** UPN — preferido para fotos e Graph quando disponível. */
  userPrincipalName?: string | null;
  /**
   * Identidade canônica para `/users/{id}/photo`: UPN → mail → GUID.
   * Preenchido no adapter a partir do snapshot.
   */
  photoIdentity?: string | null;
  /** Compat: endereço “principal” para UI/drill-down — tipicamente `userPrincipalName ?? mail`. */
  email?: string;
  jobTitle?: string;
  department?: string;
  companyName?: string;
  officeLocation?: string;
  managerId?: string | null;
  directReportIds?: string[];
  photoUrl?: string;
  isActive?: boolean;
};

export type OrgDataset = {
  generatedAt: string;
  source: "microsoft-graph" | "manual" | (string & {});
  rootIds?: string[];
  people: OrgPerson[];
  meta?: Record<string, unknown>;
};

/**
 * Modelo interno: nó da árvore (floresta).
 */
export type OrgNode = {
  person: OrgPerson;
  children: OrgNode[];
  depth: number;
  path: string[];
};
