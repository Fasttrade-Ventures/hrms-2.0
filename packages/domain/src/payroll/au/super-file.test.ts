import { describe, expect, it } from "vitest";

import { buildSuperContributionCsv } from "./super-file";

describe("super contribution csv", () => {
  it("writes the Hirix contribution header and one row", () => {
    expect(buildSuperContributionCsv([{
      employeeNumber: "E1",
      superFundName: "Example Super",
      superUsi: "ABC0001AU",
      superMemberNumber: "99",
      ordinaryTimeEarnings: 1000,
      superGuarantee: 120,
    }])).toBe(
      "employee_number,super_fund_name,super_usi,super_member_number,ordinary_time_earnings,super_guarantee,pay_date,contribution_due_date\nE1,Example Super,ABC0001AU,99,1000.00,120.00,,",
    );
  });

  it("quotes a fund name that contains a comma", () => {
    expect(buildSuperContributionCsv([{
      employeeNumber: "E1",
      superFundName: "Example, Super",
      superUsi: "ABC0001AU",
      superMemberNumber: "99",
      ordinaryTimeEarnings: 1000,
      superGuarantee: 120,
    }])).toBe(
      'employee_number,super_fund_name,super_usi,super_member_number,ordinary_time_earnings,super_guarantee,pay_date,contribution_due_date\nE1,"Example, Super",ABC0001AU,99,1000.00,120.00,,',
    );
  });
});
