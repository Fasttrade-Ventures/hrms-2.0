import { describe, expect, it } from "vitest";

import { createDbEntitlementProvider, tierIncludesModule } from "@hrms/platform";

describe("plan gates", () => {
  it("places each feature on the agreed plan", () => {
    expect(tierIncludesModule("core", "recognition")).toBe(true);
    expect(tierIncludesModule("core", "benefits")).toBe(true);
    expect(tierIncludesModule("core", "forms")).toBe(false);
    expect(tierIncludesModule("professional", "forms")).toBe(true);
    expect(tierIncludesModule("professional", "learning")).toBe(false);
    expect(tierIncludesModule("professional", "multi_level_approvals")).toBe(false);
    expect(tierIncludesModule("enterprise", "learning")).toBe(true);
    expect(tierIncludesModule("enterprise", "multi_level_approvals")).toBe(true);
    expect(tierIncludesModule("core", "letter_signatures")).toBe(false);
    expect(tierIncludesModule("professional", "letter_signatures")).toBe(true);
  });

  it("keeps legacy features for organisations that already had them", () => {
    const entitlements = createDbEntitlementProvider({
      tier: "core",
      modules: {},
      legacyModules: ["learning", "forms", "multi_level_approvals"],
    });
    expect(entitlements.hasModule("learning")).toBe(true);
    expect(entitlements.hasModule("forms")).toBe(true);
    expect(entitlements.hasModule("multi_level_approvals")).toBe(true);
    expect(entitlements.hasModule("payroll")).toBe(false);
  });

  it("still lets an owner switch off a legacy feature", () => {
    const entitlements = createDbEntitlementProvider({
      tier: "core",
      modules: { forms: false },
      legacyModules: ["forms"],
    });
    expect(entitlements.hasModule("forms")).toBe(false);
  });

  it("blocks new Core sign-ups from Learning, Forms and multi-level approvals", () => {
    const entitlements = createDbEntitlementProvider({
      tier: "core",
      modules: {},
      legacyModules: [],
    });
    expect(entitlements.hasModule("learning")).toBe(false);
    expect(entitlements.hasModule("forms")).toBe(false);
    expect(entitlements.hasModule("multi_level_approvals")).toBe(false);
    expect(entitlements.hasModule("recognition")).toBe(true);
  });
});
