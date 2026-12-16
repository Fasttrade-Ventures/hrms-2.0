import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { getPortalNav } from "@/lib/portal-nav";

const root = resolve(__dirname, "../..");

function source(path: string): string {
  return readFileSync(resolve(root, path), "utf8");
}

describe("employee self-service and benefits", () => {
  it("lets staff edit contact details on the address page", () => {
    const page = source("apps/web/src/app/(employee)/employee/profile/address/page.tsx");
    expect(page).not.toContain("Contact HR if your address needs to be updated.");
    expect(page).toContain("ContactDetailsForm");
    expect(source("apps/web/src/lib/employees/update-own-contact.ts")).toContain(
      "selfServicePatch",
    );
  });

  it("keeps the Australian payroll self-service redirect", () => {
    const page = source("apps/web/src/app/(employee)/employee/profile/payroll/page.tsx");
    expect(page).toContain('country === "AU"');
    expect(page).toContain('redirect("/employee/profile")');
  });

  it("adds benefits to the employee and HR menus", () => {
    const employee = getPortalNav("Employee");
    const hr = getPortalNav("HR Administrator");
    expect(
      employee.some((item) => item.href === "/employee/benefits" && item.label === "Benefits"),
    ).toBe(true);
    expect(hr.some((item) => item.href === "/hr/benefits" && item.label === "Benefits")).toBe(true);
    expect(employee.some((item) => item.href === "/employee/payslips")).toBe(true);
    expect(employee.some((item) => item.href === "/employee/schedule")).toBe(true);
    expect(employee.some((item) => item.href === "/employee/leave")).toBe(true);
  });
});
