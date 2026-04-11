import { describe, it, expect } from "vitest";
import { getPhotoIdentityForExport, resolvePhotoIdentityFromPerson } from "../../src/lib/photoIdentity.js";

const guid = "550e8400-e29b-41d4-a716-446655440000";

describe("resolvePhotoIdentityFromPerson", () => {
  it("prefere userPrincipalName sobre mail", () => {
    expect(
      resolvePhotoIdentityFromPerson({
        userPrincipalName: "upn@tenant.com",
        mail: "alias@brq.com",
      })
    ).toBe("upn@tenant.com");
  });

  it("usa mail se UPN ausente", () => {
    expect(resolvePhotoIdentityFromPerson({ mail: "a@company.com" })).toBe("a@company.com");
  });

  it("usa GUID em id se emails ausentes", () => {
    expect(resolvePhotoIdentityFromPerson({ id: guid })).toBe(guid);
  });
});

describe("getPhotoIdentityForExport", () => {
  it("prefere UPN em person sobre mail e nodeId slug", () => {
    expect(
      getPhotoIdentityForExport(
        {
          userPrincipalName: "upn@tenant.com",
          mail: "short@brq.com",
          id: "bruno",
        },
        "bruno"
      )
    ).toBe("upn@tenant.com");
  });

  it("usa nodeId quando é GUID e email ausente", () => {
    expect(getPhotoIdentityForExport(undefined, guid)).toBe(guid);
    expect(getPhotoIdentityForExport({ email: "" }, guid)).toBe(guid);
  });

  it("não devolve slug interno nem email inválido curto", () => {
    expect(getPhotoIdentityForExport(undefined, "caio")).toBe("");
    expect(getPhotoIdentityForExport({ email: "x@y" }, "caio")).toBe("");
  });
});
