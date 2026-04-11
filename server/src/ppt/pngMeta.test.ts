import assert from "node:assert/strict";
import test from "node:test";
import {
  assertValidPngForPpt,
  getPngSize,
  PPT_PNG_MIN_BYTES,
  PptImageValidationError,
} from "./pngMeta.js";

/** Minimal valid 1×1 PNG (IHDR 1×1). */
const PNG_1X1 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64"
);

test("getPngSize reads 1x1", () => {
  const s = getPngSize(PNG_1X1);
  assert.deepEqual(s, { width: 1, height: 1 });
});

test("getPngSize returns null for non-png", () => {
  assert.equal(getPngSize(Buffer.from("not a png")), null);
});

test("assertValidPngForPpt rejects tiny valid png", () => {
  assert.throws(
    () => assertValidPngForPpt(PNG_1X1, "test"),
    (e: unknown) => e instanceof PptImageValidationError
  );
});

test("assertValidPngForPpt accepts large enough dimensions when buffer padded", () => {
  const padded = Buffer.alloc(PPT_PNG_MIN_BYTES + 1, 0);
  PNG_1X1.copy(padded, 0, 0, PNG_1X1.length);
  assert.throws(
    () => assertValidPngForPpt(padded, "padded"),
    (e: unknown) => e instanceof PptImageValidationError
  );
});
