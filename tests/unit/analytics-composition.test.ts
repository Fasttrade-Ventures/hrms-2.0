import { describe, expect, it } from "vitest";

import { leaveRemainingHint, payrollCompositionNames } from "@/lib/analytics/composition";

describe("payrollCompositionNames", () => {
  it("hides Malaysian statutory names for Australia", () => {
    expect(payrollCompositionNames("AU")).toEqual(["Gross", "PAYG", "Super (SG)", "Net"]);
  });

  it("keeps the Malaysian statutory names", () => {
    expect(payrollCompositionNames("MY")).toEqual(["Gross", "EPF (EE)", "SOCSO (EE)", "EIS (EE)", "PCB"]);
  });
});

describe("leaveRemainingHint", () => {
  it("shows hours for Australia", () => {
    expect(leaveRemainingHint(10, "AU", 7.6)).toBe("76 hours remaining");
  });

  it("keeps days for Malaysia", () => {
    expect(leaveRemainingHint(10, "MY", 8)).toBe("10 days remaining");
  });
});
