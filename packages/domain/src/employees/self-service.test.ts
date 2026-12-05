import { describe, expect, it } from "vitest";

import { selfServicePatch } from "./self-service";

describe("selfServicePatch", () => {
  it("keeps contact fields and refuses payroll identifiers", () => {
    expect(
      selfServicePatch({
        phone: "0400000000",
        addressLine1: "1 George Street",
        addressLine2: "",
        city: "Sydney",
        state: "NSW",
        postcode: "2000",
      }),
    ).toEqual({
      phone: "0400000000",
      addressLine1: "1 George Street",
      addressLine2: null,
      city: "Sydney",
      state: "NSW",
      postcode: "2000",
    });
    expect(() => selfServicePatch({ phone: "1", taxNumber: "123456789" })).toThrow(
      "That field is updated by HR.",
    );
    expect(() => selfServicePatch({ phone: "1", epfNumber: "123" })).toThrow(
      "That field is updated by HR.",
    );
  });

  it("rejects the other payroll identifiers staff cannot edit", () => {
    for (const key of ["hourlyRate", "bsb", "socsoNumber", "eisNumber"]) {
      expect(() => selfServicePatch({ phone: "1", [key]: "1" })).toThrow(
        "That field is updated by HR.",
      );
    }
  });

  it("rejects a phone longer than 50 characters", () => {
    expect(() => selfServicePatch({ phone: "1".repeat(51) })).toThrow(
      "Phone must be 50 characters or fewer.",
    );
  });
});
