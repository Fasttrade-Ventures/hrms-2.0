import { describe, expect, it } from "vitest";

import { visibleBenefits } from "./catalogue";

describe("visibleBenefits", () => {
  it("hides inactive offers", () => {
    expect(
      visibleBenefits([
        { active: true, title: "Transit", discountText: "10% off" },
        { active: false, title: "Old gym", discountText: "5% off" },
      ]),
    ).toEqual([{ title: "Transit", discountText: "10% off" }]);
  });

  it("keeps the input order of active offers", () => {
    expect(
      visibleBenefits([
        { active: false, title: "Old gym", discountText: "5% off" },
        { active: true, title: "Transit", discountText: "10% off" },
        { active: true, title: "Cafe", discountText: "A free coffee" },
      ]),
    ).toEqual([
      { title: "Transit", discountText: "10% off" },
      { title: "Cafe", discountText: "A free coffee" },
    ]);
  });
});
