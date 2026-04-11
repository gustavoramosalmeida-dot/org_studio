import assert from "node:assert/strict";
import test from "node:test";
import { isEmailOrUpn, isGuid, isValidPhotoIdentity } from "./photoIdentity.js";

test("isGuid accepts standard UUID", () => {
  assert.equal(isGuid("550e8400-e29b-41d4-a716-446655440000"), true);
  assert.equal(isGuid("not-a-guid"), false);
});

test("isEmailOrUpn", () => {
  assert.equal(isEmailOrUpn("user@company.com"), true);
  assert.equal(isEmailOrUpn("no-at"), false);
  assert.equal(isEmailOrUpn("a@b"), false);
});

test("isValidPhotoIdentity rejects internal snapshot ids", () => {
  assert.equal(isValidPhotoIdentity("caio"), false);
  assert.equal(isValidPhotoIdentity("ricardo"), false);
});

test("isValidPhotoIdentity accepts guid and email", () => {
  assert.equal(isValidPhotoIdentity("550e8400-e29b-41d4-a716-446655440000"), true);
  assert.equal(isValidPhotoIdentity("boss@contoso.com"), true);
});
