import { describe, expect, it } from "vitest";

import { isPublicJob, toPublicJob } from "./public-job";

const open = {
  id: "req-1",
  title: "Accountant",
  description: "Month-end close",
  employmentType: "full_time",
  status: "open",
  published: true,
  salaryMin: 60000,
  salaryMax: 80000,
  currency: "AUD",
};

describe("public jobs", () => {
  it("publishes only an open requisition that HR marked published", () => {
    expect(isPublicJob({ status: "open", published: true })).toBe(true);
    expect(isPublicJob({ status: "open", published: false })).toBe(false);
    expect(isPublicJob({ status: "on_hold", published: true })).toBe(false);
    expect(isPublicJob({ status: "closed", published: true })).toBe(false);
  });

  it("keeps the organisation currency and hides a closed role", () => {
    expect(toPublicJob(open)).toMatchObject({
      title: "Accountant",
      currency: "AUD",
      salaryMin: 60000,
    });
    expect(toPublicJob({ ...open, currency: "MYR" })?.currency).toBe("MYR");
    expect(toPublicJob({ ...open, currency: "SGD" })?.currency).toBe("MYR");
    expect(toPublicJob({ ...open, status: "closed" })).toBeNull();
    expect(toPublicJob({ ...open, status: "on_hold" })).toBeNull();
    expect(toPublicJob({ ...open, published: false })).toBeNull();
    expect(toPublicJob({ ...open, description: null })?.description).toBe("");
  });
});
