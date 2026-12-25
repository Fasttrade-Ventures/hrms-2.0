import { readFileSync } from "node:fs";
import path from "node:path";

import { loadAwardPack, loadPaygSchedule, lookupPaygWithholding, requirePaygSchedule, type PaygSchedule } from "@hrms/domain";
import { describe, expect, it } from "vitest";

import {
  BUNDLED_PAYG_FILE,
  bundledAwardPacks,
  bundledFileChecksum,
  bundledPaygSchedules,
} from "@/lib/payroll/au/bundled";
import { assertPackChecksum } from "@/lib/payroll/au/pack-checksum";
import { mergePaygSchedules } from "@/lib/payroll/au/statutory";

const BUNDLED_DIR = path.resolve(__dirname, "../../apps/web/src/lib/payroll/au/bundled");

function body(file: string): string {
  return readFileSync(path.join(BUNDLED_DIR, file), "utf8");
}

async function schedule(): Promise<PaygSchedule> {
  const [bundled] = await bundledPaygSchedules();
  if (!bundled) throw new Error("No bundled schedule.");
  return bundled;
}

function withhold(
  paygSchedule: PaygSchedule,
  taxableEarnings: number,
  frequency: "weekly" | "biweekly" | "monthly",
  taxFreeThreshold: boolean,
  studyLoan = false,
): number {
  return lookupPaygWithholding({ taxableEarnings, frequency, taxFreeThreshold, studyLoan, schedule: paygSchedule });
}

describe("bundled Australian packs", () => {
  it("ships files whose checksums pass the upload check", () => {
    for (const file of [BUNDLED_PAYG_FILE, ...bundledAwardPacks().map((pack) => pack.file)]) {
      expect(() => assertPackChecksum(body(file), bundledFileChecksum(file))).not.toThrow();
    }
    expect(() => loadPaygSchedule(JSON.parse(body(BUNDLED_PAYG_FILE)))).not.toThrow();
  });

  it("loads the three bundled Fair Work awards from the 2026 wage determinations", () => {
    const packs = bundledAwardPacks();
    expect(packs.map((row) => row.pack.id)).toEqual(["MA000002", "MA000004", "MA000009"]);
    for (const { file, pack } of packs) {
      expect(loadAwardPack(JSON.parse(body(file)))).toEqual(pack);
      expect(pack.effectiveFrom).toBe("2026-07-01");
      expect(pack.sourceUrl).toMatch(/^https:\/\/www\.fwc\.gov\.au\//);
      expect(pack.casualLoadingRate).toBe(0.25);
    }
    const clerks = packs[0]!.pack;
    expect(clerks.classifications.find((row) => row.code === "L2Y1")?.hourlyRate).toBe(29.45);
    expect(packs.map((row) => row.pack.annualLeaveLoading)).toEqual([0.175, 0.175, 0.175]);
    expect(packs.map((row) => row.pack.casualOvertimeIncludesLoading ?? false)).toEqual([
      true,
      true,
      false,
    ]);
  });

  it("matches the ATO Schedule 15 working holiday maker examples", async () => {
    const paygSchedule = await schedule();
    const whm = (taxableEarnings: number, prior: number, scale = "working_holiday_maker" as const) =>
      lookupPaygWithholding({
        taxableEarnings,
        frequency: "monthly",
        taxFreeThreshold: false,
        studyLoan: false,
        schedule: paygSchedule,
        scale,
        priorPaymentsThisIncomeYear: prior,
      });
    expect(whm(680.7, 0)).toBe(102);
    expect(whm(2825.75, 10_000)).toBe(424);
    expect(whm(8173.2, 47_000)).toBe(2452);
    expect(whm(1000.99, 140_000)).toBe(370);
    expect(whm(1001.99, 200_000)).toBe(450);
    expect(
      lookupPaygWithholding({
        taxableEarnings: 1001.99,
        frequency: "weekly",
        taxFreeThreshold: false,
        studyLoan: true,
        schedule: paygSchedule,
        scale: "working_holiday_maker_no_tfn",
      }),
    ).toBe(450);
  });

  it("matches the ATO 2026-27 Schedule 1 and Schedule 8 worked examples", async () => {
    const paygSchedule = await schedule();
    expect(paygSchedule.effectiveFrom).toBe("2026-07-01");
    expect(paygSchedule.effectiveTo).toBe("2027-06-30");

    expect(withhold(paygSchedule, 361.99, "weekly", true)).toBe(0);
    expect(withhold(paygSchedule, 1000, "weekly", true)).toBe(138);
    expect(withhold(paygSchedule, 1000, "weekly", false)).toBe(249);
    expect(withhold(paygSchedule, 2000, "biweekly", true)).toBe(276);

    const stsl = (earnings: number, frequency: "weekly" | "biweekly" | "monthly", threshold: boolean) =>
      withhold(paygSchedule, earnings, frequency, threshold, true) -
      withhold(paygSchedule, earnings, frequency, threshold);
    expect(stsl(2608.36, "weekly", true)).toBe(193);
    expect(stsl(4409.75, "biweekly", true)).toBe(260);
    expect(stsl(10627.88, "monthly", false)).toBe(979);
    expect(stsl(1200, "weekly", true)).toBe(0);
    expect(stsl(1200, "weekly", false)).toBeGreaterThan(0);
  });

  it("adds one cent to monthly earnings ending in 33 cents before converting to weekly", async () => {
    const paygSchedule = await schedule();
    expect(withhold(paygSchedule, 4333.32, "monthly", false)).toBe(1075);
    expect(withhold(paygSchedule, 4333.33, "monthly", false)).toBe(1079);
  });

  it("prefers an uploaded schedule and falls back to the bundled one", async () => {
    const bundled = await bundledPaygSchedules();
    const sameYear = { ...bundled[0]!, checksum: "uploaded-same-year" };
    const nextYear = {
      ...bundled[0]!,
      checksum: "uploaded-next-year",
      effectiveFrom: "2027-07-01",
      effectiveTo: "2028-06-30",
    };

    expect(requirePaygSchedule(mergePaygSchedules([], bundled), "2026-12-31").checksum).toBe(bundled[0]!.checksum);
    expect(requirePaygSchedule(mergePaygSchedules([sameYear], bundled), "2026-12-31").checksum).toBe(
      "uploaded-same-year",
    );
    expect(requirePaygSchedule(mergePaygSchedules([nextYear], bundled), "2027-08-01").checksum).toBe(
      "uploaded-next-year",
    );
    expect(requirePaygSchedule(mergePaygSchedules([nextYear], bundled), "2026-12-31").checksum).toBe(
      bundled[0]!.checksum,
    );
  });
});
