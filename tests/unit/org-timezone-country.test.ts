import { describe, expect, it } from "vitest";

import { orgTimezoneForCountry, timezoneForAustralianState } from "@/lib/datetime/org-timezone";
import { formatPortalTime } from "@/lib/locale";

describe("Australian state timezones", () => {
  it.each([
    ["NSW", "Australia/Sydney"],
    ["ACT", "Australia/Sydney"],
    ["VIC", "Australia/Melbourne"],
    ["QLD", "Australia/Brisbane"],
    ["SA", "Australia/Adelaide"],
    ["WA", "Australia/Perth"],
    ["TAS", "Australia/Hobart"],
    ["NT", "Australia/Darwin"],
  ])("%s uses %s", (state, zone) => {
    expect(timezoneForAustralianState(state)).toBe(zone);
    expect(orgTimezoneForCountry("AU", state)).toBe(zone);
  });

  it("keeps Kuala Lumpur for Malaysian organizations", () => {
    expect(orgTimezoneForCountry("MY", "Selangor")).toBe("Asia/Kuala_Lumpur");
    expect(orgTimezoneForCountry("MY", null)).toBe("Asia/Kuala_Lumpur");
  });

  it("formats a time in the organization timezone", () => {
    const lockedAt = new Date("2026-11-10T14:30:00Z");
    expect(formatPortalTime(lockedAt, "MY", true, "Asia/Kuala_Lumpur")).toMatch(/^10:30\s?pm$/i);
    expect(formatPortalTime(lockedAt, "AU", true, "Australia/Sydney")).toMatch(/^01:30\s?am$/i);
  });
});
