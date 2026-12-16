import { describe, expect, it } from "vitest";

import { requireSuperRate, superGuaranteeAmount } from "./super";

describe("super guarantee", () => {
  it("is 12 percent of ordinary time earnings", () => {
    expect(superGuaranteeAmount(1000, 0.12)).toBe(120);
  });

  it("uses the open-ended row and rejects a rate above 20 percent", () => {
    expect(requireSuperRate([{ effectiveFrom: "2025-07-01", effectiveTo: null, rate: 0.12 }], "2026-12-04")).toBe(0.12);
    expect(() => requireSuperRate([{ effectiveFrom: "2025-07-01", effectiveTo: null, rate: 0.25 }], "2026-12-04")).toThrow(
      "Super guarantee rate is not usable.",
    );
    expect(() => requireSuperRate([{ effectiveFrom: "2026-01-01", effectiveTo: "2026-06-30", rate: 0.12 }], "2026-12-04")).toThrow(
      "Super guarantee rate is not loaded for 2026-12-04.",
    );
  });
});
