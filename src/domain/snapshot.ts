export { PersonSchema, SnapshotSchema, type Person, type Snapshot } from "./snapshot/schema.js";

import { SnapshotSchema, type Snapshot } from "./snapshot/schema.js";

export function parseSnapshot(input: unknown): Snapshot {
  return SnapshotSchema.parse(input);
}
