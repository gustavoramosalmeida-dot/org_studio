import { z } from "zod";

export const OrgPersonSchema = z.object({
  id: z.string().min(1),
  displayName: z.string().min(1),
  mail: z.string().nullable().optional(),
  userPrincipalName: z.string().nullable().optional(),
  photoIdentity: z.string().nullable().optional(),
  email: z.string().optional(),
  jobTitle: z.string().optional(),
  department: z.string().optional(),
  companyName: z.string().optional(),
  officeLocation: z.string().optional(),
  managerId: z.string().nullable().optional(),
  directReportIds: z.array(z.string()).optional(),
  photoUrl: z.string().optional(),
  isActive: z.boolean().optional(),
});

export type OrgPersonInput = z.infer<typeof OrgPersonSchema>;

export const OrgDatasetSchema = z.object({
  generatedAt: z.string().min(1),
  source: z.string().min(1),
  rootIds: z.array(z.string()).optional(),
  people: z.array(OrgPersonSchema),
  meta: z.record(z.string(), z.unknown()).optional(),
});

export type OrgDatasetInput = z.infer<typeof OrgDatasetSchema>;
