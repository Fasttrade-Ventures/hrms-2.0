import { expect, it } from "vitest";

import { buildTenantObjectKey } from "@hrms/platform";

it("gives files with the same name separate storage paths", () => {
  const key = () => buildTenantObjectKey("org-1", "employee-documents", "my contract.pdf");
  expect(key()).toMatch(/^org\/org-1\/employee-documents\/[0-9a-f-]{36}\/my_contract\.pdf$/);
  expect(key()).not.toBe(key());
});
