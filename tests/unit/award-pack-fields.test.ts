import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

const root = resolve(__dirname, "../..");

function source(path: string): string {
  return readFileSync(resolve(root, path), "utf8");
}

describe("award pack fields", () => {
  it("keeps hourly rate and treats the pack as optional on the employee form", () => {
    const form = source("apps/web/src/components/hr/employees/au-employee-fields.tsx");

    expect(form).toContain("Hourly rate (A$)");
    expect(form).toContain("No award pack");
    expect(form).toContain("The stored hourly rate is used when no award pack is selected.");
    expect(form.toLowerCase()).not.toContain("pack is required");
    expect(form).toContain('name="awardPackId"');
    expect(form).toContain('name="awardClassificationCode"');
    expect(form).toContain('<option value="">No award pack</option>');
  });

  it("shows the pack upload beside the Australian pay file", () => {
    const page = source("apps/web/src/app/(hr)/hr/payroll/page.tsx");
    const upload = source("apps/web/src/components/hr/payroll/award-pack-upload-form.tsx");
    const auBlock = page.slice(page.indexOf("showAuPayFile(country)"), page.indexOf("payruns.length"));

    expect(auBlock).toContain("<AuPayFileForm />");
    expect(auBlock).toContain("<AwardPackUploadForm />");
    expect(upload).toContain("Award pack JSON");
    expect(upload).toContain("SHA-256 checksum");
    expect(upload).toContain("stored hourly rate.");
  });
});
