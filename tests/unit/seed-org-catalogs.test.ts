import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  removeUnusedMalaysianLeaveTypes,
  seedOrgCatalogs,
} from "../../apps/web/src/lib/platform/seed-org-catalogs";

function createAdminMock() {
  const inserts: Array<{ table: string; payload: unknown }> = [];
  const upserts: Array<{ table: string; payload: unknown }> = [];

  const client = {
    from(table: string) {
      const builder: Record<string, unknown> = {};
      const chain = () => builder;
      builder.select = vi.fn(chain);
      builder.eq = vi.fn(chain);
      builder.is = vi.fn(chain);
      builder.in = vi.fn(chain);
      builder.upsert = vi.fn((payload: unknown) => {
        upserts.push({ table, payload });
        return Promise.resolve({ error: null });
      });
      builder.insert = vi.fn((payload: unknown) => {
        inserts.push({ table, payload });
        return Promise.resolve({ error: null });
      });
      builder.then = (resolve: (value: { data: unknown[]; error: null }) => void) => {
        resolve({ data: [], error: null });
      };
      return builder;
    },
  };

  return { client, inserts, upserts };
}

describe("seedOrgCatalogs", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("upserts leave/claim types and inserts missing payroll components", async () => {
    const { client, inserts, upserts } = createAdminMock();
    const result = await seedOrgCatalogs(client as never, "org-1");

    expect(result.leaveTypes).toBe(7);
    expect(result.claimTypes).toBe(4);
    expect(upserts.some((row) => row.table === "leave_types")).toBe(true);
    expect(upserts.some((row) => row.table === "claim_types")).toBe(true);
    expect(inserts.some((row) => row.table === "payroll_components")).toBe(true);
  });

  it("is idempotent when upsert reports duplicate", async () => {
    const { client } = createAdminMock();
    client.from = ((table: string) => {
      const builder: Record<string, unknown> = {};
      const chain = () => builder;
      builder.select = vi.fn(chain);
      builder.eq = vi.fn(chain);
      builder.upsert = vi.fn(() =>
        Promise.resolve({ error: { message: "duplicate key value violates unique constraint" } }),
      );
      builder.insert = vi.fn(() => Promise.resolve({ error: null }));
      builder.then = (resolve: (value: { data: unknown[]; error: null }) => void) => {
        resolve({ data: [{ code: "BASIC" }], error: null });
      };
      return builder;
    }) as typeof client.from;

    await expect(seedOrgCatalogs(client as never, "org-1")).resolves.toMatchObject({
      leaveTypes: 7,
      claimTypes: 4,
    });
  });

  it("seeds NES leave types for an Australian organization", async () => {
    const { client, upserts } = createAdminMock();
    const result = await seedOrgCatalogs(client as never, "org-1", "AU");
    const names = upserts
      .filter((row) => row.table === "leave_types")
      .map((row) => (row.payload as { name: string }).name);
    expect(result.leaveTypes).toBe(7);
    expect(names).toEqual([
      "Annual leave",
      "Personal/carer's leave",
      "Compassionate leave",
      "Family and domestic violence leave",
      "Unpaid leave",
      "Parental leave",
      "Long service leave",
    ]);
    expect(names).not.toContain("Medical Leave");
    const codes = upserts
      .filter((row) => row.table === "leave_types")
      .map((row) => (row.payload as { code?: string }).code);
    expect(codes).toEqual([
      "nes_annual",
      "nes_personal",
      "nes_compassionate",
      "nes_fdv",
      "unpaid",
      "nes_parental",
      "lsl",
    ]);
  });

  it("loads the bundled award packs for an Australian organization only", async () => {
    const au = createAdminMock();
    const result = await seedOrgCatalogs(au.client as never, "org-1", "AU");
    const packs = au.upserts
      .filter((row) => row.table === "award_packs")
      .flatMap((row) => row.payload as Array<{ organization_id: string; name: string; checksum: string }>);
    expect(result.awardPacks).toBe(3);
    expect(packs.map((row) => row.name)).toEqual([
      "Clerks—Private Sector Award 2020 [MA000002]",
      "General Retail Industry Award 2020 [MA000004]",
      "Hospitality Industry (General) Award 2020 [MA000009]",
    ]);
    expect(packs.every((row) => row.organization_id === "org-1" && /^[0-9a-f]{64}$/.test(row.checksum))).toBe(true);

    const my = createAdminMock();
    await expect(seedOrgCatalogs(my.client as never, "org-1")).resolves.toMatchObject({ awardPacks: 0 });
    expect(my.upserts.some((row) => row.table === "award_packs")).toBe(false);
  });

  it("drops Malaysian leave types that no leave request uses", async () => {
    const deleted: string[] = [];
    const client = {
      from(table: string) {
        const filters: Record<string, unknown> = {};
        const builder: Record<string, unknown> = {};
        const chain = () => builder;
        builder.select = vi.fn(chain);
        builder.is = vi.fn(chain);
        builder.in = vi.fn(chain);
        builder.delete = vi.fn(() => {
          filters.delete = true;
          return builder;
        });
        builder.eq = vi.fn((column: string, value: unknown) => {
          filters[column] = value;
          return builder;
        });
        builder.then = (resolve: (value: unknown) => void) => {
          if (table === "leave_types" && filters.delete) {
            deleted.push(filters.id as string);
            resolve({ error: null });
          } else if (table === "leave_types") {
            resolve({ data: [{ id: "annual" }, { id: "medical" }], error: null });
          } else {
            resolve({ count: filters.leave_type_id === "annual" ? 2 : 0, error: null });
          }
        };
        return builder;
      },
    };

    await expect(removeUnusedMalaysianLeaveTypes(client as never, "org-1")).resolves.toBe(1);
    expect(deleted).toEqual(["medical"]);
  });
});
