import { money } from "@hrms/domain";
import { describe, expect, it } from "vitest";

import { buildEmployeePayrunComputeInput } from "@/lib/payroll/build-compute-input";

const flags = { isEpf: true, isSocso: true, isEis: true, isPcb: true, isHrdf: true };

function input(basicLine: number, contractBasic: number) {
  return buildEmployeePayrunComputeInput({
    lines: [{ code: "BASIC", amount: money(basicLine), flags }],
    profile: { date_of_birth: "1990-11-11", citizenship: "citizen", basic_salary: contractBasic },
    compensation: { basic_salary: contractBasic, pay_basis: "monthly" },
    dependents: [],
    frequency: "monthly",
    asOf: "2026-12-31",
    country: "MY",
    employmentAct: { periodEnd: "2026-12-31", payDate: "2026-12-31" },
  });
}

describe("Employment Act context for a Malaysian pay line", () => {
  it("uses the contract basic so a prorated joiner is not flagged", () => {
    expect(input(900, 3000).employmentAct?.monthlyBasic).toBe(3000);
  });

  it("uses the basic actually paid when HR raises it on the draft line", () => {
    expect(input(1700, 1500).employmentAct?.monthlyBasic).toBe(1700);
  });
});
