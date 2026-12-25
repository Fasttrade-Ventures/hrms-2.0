import { describe, expect, it } from "vitest";

import type { PublicJob } from "@hrms/domain";

import {
  buildJobPostingJsonLd,
  calendarDate,
  jsonLdScript,
  plainDescription,
  publicCareerUrl,
} from "@/lib/recruitment/job-posting";

const job: PublicJob = {
  id: "11111111-1111-4111-8111-111111111111",
  title: "Senior Accountant",
  description: "Own month-end close.\nSupervise one junior accountant.",
  employmentType: "full_time",
  salaryMin: 6000,
  salaryMax: 8000,
  currency: "MYR",
};

describe("public career URLs", () => {
  it("builds the role link and the list link", () => {
    expect(publicCareerUrl("asyraf-digital", job.id, "https://hirix.example")).toBe(
      `https://hirix.example/careers/asyraf-digital/${job.id}`,
    );
    expect(publicCareerUrl("asyraf-digital", undefined, "https://hirix.example")).toBe(
      "https://hirix.example/careers/asyraf-digital",
    );
  });
});

describe("job posting data", () => {
  const base = {
    job,
    organizationName: "Asyraf Digital",
    url: "https://hirix.example/careers/asyraf-digital/x",
    datePosted: "2026-12-05",
  };

  it("describes the role, employer and posting date", () => {
    const data = buildJobPostingJsonLd({ ...base, branchName: null });
    expect(data).toMatchObject({
      "@context": "https://schema.org",
      "@type": "JobPosting",
      title: "Senior Accountant",
      datePosted: "2026-12-05",
      employmentType: "FULL_TIME",
      hiringOrganization: { "@type": "Organization", name: "Asyraf Digital" },
    });
    expect(data).not.toHaveProperty("jobLocation");
  });

  it("never includes salary, because the pay period is not recorded", () => {
    expect(buildJobPostingJsonLd({ ...base, branchName: null })).not.toHaveProperty("baseSalary");
  });

  it("adds a location from the branch and the currency's country", () => {
    const data = buildJobPostingJsonLd({ ...base, branchName: "Kuala Lumpur HQ" });
    expect(data.jobLocation).toEqual({
      "@type": "Place",
      address: {
        "@type": "PostalAddress",
        addressLocality: "Kuala Lumpur HQ",
        addressCountry: "MY",
      },
    });
  });

  it("omits the employment type when it has no schema.org equivalent", () => {
    const data = buildJobPostingJsonLd({
      ...base,
      job: { ...job, employmentType: "temporary" },
      branchName: null,
    });
    expect(data).not.toHaveProperty("employmentType");
  });

  it("escapes angle brackets so the script tag cannot be closed early", () => {
    const text = jsonLdScript({ description: "</script><script>alert(1)</script>" });
    expect(text).not.toContain("</script>");
    expect(text).toContain("\\u003c/script");
  });
});

describe("description text and dates", () => {
  it("flattens and truncates descriptions", () => {
    expect(plainDescription("One\n\nTwo   three", 100)).toBe("One Two three");
    expect(plainDescription("a".repeat(30), 10)).toBe(`${"a".repeat(9)}…`);
  });

  it("uses the company's time zone for the posting date", () => {
    // 2026-12-04 17:30 UTC is already 5 December in Kuala Lumpur.
    expect(calendarDate("2026-12-04T17:30:00Z", "MYR")).toBe("2026-12-05");
    expect(calendarDate("2026-12-04T17:30:00Z", "AUD")).toBe("2026-12-05");
    expect(calendarDate("2026-12-04T15:30:00Z", "AUD", "Australia/Perth")).toBe("2026-12-04");
    expect(calendarDate("2026-12-04T15:30:00Z", "AUD", "Australia/Sydney")).toBe("2026-12-05");
  });
});
