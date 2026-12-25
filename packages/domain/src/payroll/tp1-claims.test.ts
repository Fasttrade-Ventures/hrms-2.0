import { describe, expect, it } from "vitest";

import { sumTp1ReliefClaims, tp1ReliefCatalog } from "./tp1-claims";

describe("sumTp1ReliefClaims", () => {
  it("caps lifestyle claims at the YA2026 RM2,500 limit", () => {
    expect(sumTp1ReliefClaims({ lifestyle: 4000 }, "2026-06-30")).toBe(2500);
  });

  it("adds uncapped parent medical claims and keeps a legacy otherReliefs total", () => {
    expect(sumTp1ReliefClaims({ parentsMedical: 1200, otherReliefs: 300 }, "2026-03-31")).toBe(1500);
  });

  it("uses the YA2027 catalog, including sports footwear", () => {
    const catalog = tp1ReliefCatalog("2027-01-31");
    expect(catalog.some((item) => item.key === "sportsFootwear")).toBe(true);
    expect(sumTp1ReliefClaims({ sports: 900, sportsFootwear: 400 }, "2027-02-28")).toBe(1200);
  });
});
