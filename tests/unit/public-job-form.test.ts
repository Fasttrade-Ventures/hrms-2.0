import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { CareersBoard } from "@/components/careers/careers-board";
import { CareersRole } from "@/components/careers/careers-role";
import { createRequisitionSchema, publicJobApplicationSchema } from "@hrms/validation";

const jobId = "11111111-1111-4111-8111-111111111111";

describe("requisition publish fields", () => {
  it("accepts a published requisition with a salary range", () => {
    const parsed = createRequisitionSchema.parse({
      title: "Accountant",
      published: "true",
      salaryMin: "60000",
      salaryMax: "80000",
      headcount: "1",
    });
    expect(parsed.published).toBe(true);
    expect(parsed.salaryMin).toBe(60000);
    expect(parsed.salaryMax).toBe(80000);
  });

  it("treats a missing publish checkbox as unpublished and blank salary as hidden", () => {
    const parsed = createRequisitionSchema.parse({
      title: "Accountant",
      published: false,
      salaryMin: "",
      salaryMax: "",
    });
    expect(parsed.published).toBe(false);
    expect(parsed.salaryMin).toBeNull();
    expect(parsed.salaryMax).toBeNull();
  });

  it("rejects a salary maximum below the minimum", () => {
    expect(() =>
      createRequisitionSchema.parse({
        title: "Accountant",
        salaryMin: 80000,
        salaryMax: 60000,
      }),
    ).toThrow(/maximum/i);
  });

  it("accepts a public application", () => {
    const parsed = publicJobApplicationSchema.parse({
      orgSlug: "northwind",
      requisitionId: jobId,
      fullName: "  Aina Rahman  ",
      email: "Aina@Example.com",
      phone: "  ",
    });
    expect(parsed.fullName).toBe("Aina Rahman");
    expect(parsed.email).toBe("Aina@Example.com");
    expect(parsed.phone).toBeNull();
  });
});

describe("careers board", () => {
  it("lists a Malaysian role with a link to its page and hides nothing that was not passed in", () => {
    const html = renderToStaticMarkup(
      createElement(CareersBoard, {
        organizationName: "Northwind",
        orgSlug: "northwind",
        jobs: [
          {
            id: jobId,
            title: "Accountant",
            description: "Month-end close",
            employmentType: "full_time",
            salaryMin: 60000,
            salaryMax: 80000,
            currency: "MYR",
          },
        ],
      }),
    );

    expect(html).toContain("Northwind careers");
    expect(html).toContain("Accountant");
    expect(html).toContain("Month-end close");
    expect(html).toContain("Full-time");
    expect(html).toContain("RM 60,000.00");
    expect(html).toContain("RM 80,000.00");
    expect(html).toContain(`/careers/northwind/${jobId}`);
    expect(html).toContain("View role");
    expect(html).not.toContain('name="full_name"');
    expect(html).toContain("/careers/northwind/feed.json");
    expect(html).not.toContain("Fair Work");
  });

  it("shows the apply form and copy link on the role page", () => {
    const html = renderToStaticMarkup(
      createElement(CareersRole, {
        organizationName: "Northwind",
        orgSlug: "northwind",
        job: {
          id: jobId,
          title: "Accountant",
          description: "Month-end close",
          employmentType: "full_time",
          salaryMin: 60000,
          salaryMax: 80000,
          currency: "MYR",
        },
      }),
    );

    expect(html).toContain("Accountant");
    expect(html).toContain("Apply for this role");
    expect(html).toContain('name="full_name"');
    expect(html).toContain('name="email"');
    expect(html).toContain("Copy link");
    expect(html).toContain("/careers/northwind");
  });

  it("formats an Australian salary with A$", () => {
    const html = renderToStaticMarkup(
      createElement(CareersBoard, {
        organizationName: "Southwind",
        orgSlug: "southwind",
        jobs: [
          {
            id: jobId,
            title: "Bookkeeper",
            description: "",
            employmentType: null,
            salaryMin: 70000,
            salaryMax: null,
            currency: "AUD",
          },
        ],
      }),
    );

    expect(html).toContain("From A$70,000.00");
    expect(html).not.toContain("RM ");
  });

  it("shows an empty state when nothing is published and open", () => {
    const html = renderToStaticMarkup(
      createElement(CareersBoard, {
        organizationName: "Northwind",
        orgSlug: "northwind",
        jobs: [],
      }),
    );

    expect(html).toContain("No open roles right now");
    expect(html).not.toContain('name="full_name"');
  });
});
