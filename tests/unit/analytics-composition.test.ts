import { describe, expect, it } from "vitest";

import { payrollCompositionNames } from "@/lib/analytics/composition";

describe("payrollCompositionNames", () => {
  it("hides Malaysian statutory names for Australia", () => {
    expect(payrollCompositionNames("AU")).toEqual(["Gross", "PAYG", "Super (SG)", "Net"]);
  });

  it("keeps the Malaysian statutory names", () => {
    expect(payrollCompositionNames("MY")).toEqual(["Gross", "EPF (EE)", "SOCSO (EE)", "EIS (EE)", "PCB"]);
  });
});
