import { describe, expect, it } from "vitest";

import { auStarterPackSchema } from "@hrms/validation";

import { copyStarterPack } from "@/lib/recruitment/starter-pack";

describe("starter pack", () => {
  it("accepts tax and super details without an hourly rate", () => {
    const parsed = auStarterPackSchema.parse({
      employmentBasis: "full_time",
      taxNumber: "123456789",
      bsb: "062000",
      bankAccountNumber: "12345678",
      superFundName: "Example Super",
      superUsi: "ABC0001AU",
      superMemberNumber: "99",
      taxFreeThreshold: true,
      studyLoan: false,
    });
    expect(copyStarterPack(parsed)).toEqual({
      employment_basis: "full_time",
      tax_number: "123456789",
      tax_free_threshold: true,
      study_loan: false,
      bsb: "062000",
      bank_account_number: "12345678",
      super_fund_name: "Example Super",
      super_usi: "ABC0001AU",
      super_member_number: "99",
    });
  });

  it("rejects a short tax file number", () => {
    expect(
      auStarterPackSchema.safeParse({
        employmentBasis: "casual",
        taxNumber: "1234",
        bsb: "062000",
        bankAccountNumber: "1",
        superFundName: "Example Super",
        superUsi: "ABC0001AU",
        superMemberNumber: "99",
        taxFreeThreshold: false,
        studyLoan: false,
      }).success,
    ).toBe(false);
  });
});
