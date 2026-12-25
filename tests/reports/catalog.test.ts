import { describe, expect, it } from "vitest";

import { getReportDefinition } from "@/lib/reports/catalog";

describe("report catalog", () => {
  it("describes leave balances in hours for Australia", () => {
    expect(getReportDefinition("leave-balances", "AU")?.description).toBe(
      "Entitlement, used, pending, and remaining hours per employee and leave type.",
    );
  });

  it("keeps leave balances in days for Malaysia", () => {
    expect(getReportDefinition("leave-balances")?.description).toBe(
      "Entitlement, used, pending, and remaining days per employee and leave type.",
    );
    expect(getReportDefinition("leave-balances", "MY")?.description).toBe(
      getReportDefinition("leave-balances")?.description,
    );
  });

  it("leaves other reports unchanged for Australia", () => {
    expect(getReportDefinition("headcount", "AU")).toEqual(getReportDefinition("headcount", "MY"));
  });
});
