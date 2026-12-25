import { loadAwardPack, loadPaygSchedule, type AwardPack, type PaygSchedule } from "@hrms/domain";

import checksums from "./checksums.json";
import clerks from "./ma000002-2026-07-01.json";
import retail from "./ma000004-2026-07-01.json";
import hospitality from "./ma000009-2026-07-01.json";

/** Built by scripts/build-au-bundled-packs.ts. Checksums are the SHA-256 of each file, as on upload. */
export type BundledAwardPack = { file: string; checksum: string; pack: AwardPack };

const AWARD_FILES = [
  ["ma000002-2026-07-01.json", clerks],
  ["ma000004-2026-07-01.json", retail],
  ["ma000009-2026-07-01.json", hospitality],
] as const;

export const BUNDLED_PAYG_FILE = "ato-payg-2026-07-01.json";

export function bundledFileChecksum(file: string): string {
  const checksum = (checksums as Record<string, string>)[file];
  if (!checksum) throw new Error(`No checksum for bundled file ${file}.`);
  return checksum;
}

export function bundledAwardPacks(): BundledAwardPack[] {
  return AWARD_FILES.map(([file, raw]) => ({
    file,
    checksum: bundledFileChecksum(file),
    pack: loadAwardPack(raw),
  }));
}

let paygSchedules: Promise<PaygSchedule[]> | null = null;

/** ATO schedules shipped with Hirix. Used when no uploaded schedule covers the pay date. */
export function bundledPaygSchedules(): Promise<PaygSchedule[]> {
  paygSchedules ??= import("./ato-payg-2026-07-01.json")
    .then((module) => [loadPaygSchedule(module.default)])
    .catch((error: unknown) => {
      paygSchedules = null;
      throw error;
    });
  return paygSchedules;
}
