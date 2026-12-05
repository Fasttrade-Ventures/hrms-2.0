import { describe, expect, it } from "vitest";

import { money, roundCents } from "../../money";

describe("roundCents", () => {
  it("rounds half-up to two decimal places", () => {
    expect(roundCents(money("1.005")).toFixed(2)).toBe("1.01");
    expect(roundCents(money("1.004")).toFixed(2)).toBe("1.00");
  });
});
