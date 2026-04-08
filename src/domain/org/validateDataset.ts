import type { OrgDataset, OrgPerson } from "./types.js";
import { OrgDatasetSchema, type OrgDatasetInput } from "./schema.js";
import { warn, type OrgWarning } from "./warnings.js";

export type ValidateDatasetResult = {
  dataset: OrgDataset;
  byId: Map<string, OrgPerson>;
  warnings: OrgWarning[];
};

/**
 * Valida input com Zod, normaliza defaults (isActive: true),
 * constrói mapa byId e reporta warnings (ids duplicados, etc.).
 */
export function validateDataset(input: unknown): ValidateDatasetResult {
  const parsed: OrgDatasetInput = OrgDatasetSchema.parse(input);
  const warnings: OrgWarning[] = [];

  const people: OrgPerson[] = parsed.people.map((p) => ({
    ...p,
    isActive: p.isActive ?? true,
  }));

  const byId = new Map<string, OrgPerson>();
  const seenIds = new Set<string>();

  for (const p of people) {
    if (seenIds.has(p.id)) {
      warnings.push(warn("DUPLICATE_ID", `Id duplicado: ${p.id}`, { id: p.id }));
      continue;
    }
    seenIds.add(p.id);
    byId.set(p.id, p);
  }

  const dataset: OrgDataset = {
    generatedAt: parsed.generatedAt,
    source: parsed.source,
    rootIds: parsed.rootIds,
    people: Array.from(byId.values()),
    meta: parsed.meta,
  };

  return { dataset, byId, warnings };
}
