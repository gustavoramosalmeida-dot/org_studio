import { z } from "zod";

export const PersonSchema = z.object({
  id: z.string().min(1),
  displayName: z.string().min(1),
  jobTitle: z.string().optional(),
  department: z.string().optional(),
  mail: z.string().optional(),
  userPrincipalName: z.string().optional(),
});

export type Person = z.infer<typeof PersonSchema>;

export const SnapshotSchema = z.object({
  snapshotId: z.string().min(1),
  rootId: z.string().min(1),
  peopleById: z.record(z.string(), PersonSchema),
  baselineManagerById: z.record(z.string(), z.string().nullable()),
});

export type Snapshot = z.infer<typeof SnapshotSchema>;
