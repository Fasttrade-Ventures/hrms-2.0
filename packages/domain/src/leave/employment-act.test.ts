import { describe, expect, it } from "vitest";

import {
  EA_HOSPITALISATION_AGGREGATE_DAYS,
  EA_MATERNITY_LEAVE_DAYS,
  EA_PATERNITY_LEAVE_DAYS,
  eaAnnualLeaveMinimum,
  eaHospitalisationRemainingDays,
  eaSickLeaveMinimum,
  eaYearsOfService,
} from "./employment-act";

describe("Employment Act 1955 leave minimums", () => {
  it("exposes statutory maternity, paternity, and hospitalisation constants", () => {
    expect(EA_MATERNITY_LEAVE_DAYS).toBe(98);
    expect(EA_PATERNITY_LEAVE_DAYS).toBe(7);
    expect(EA_HOSPITALISATION_AGGREGATE_DAYS).toBe(60);
  });

  it("calculates completed years of service", () => {
    expect(eaYearsOfService("2025-06-15", "2026-06-14")).toBe(0);
    expect(eaYearsOfService("2025-06-15", "2026-06-15")).toBe(1);
    expect(eaYearsOfService("2021-01-01", "2026-12-25")).toBe(5);
  });

  it("returns s.60E annual leave minimums by tenure", () => {
    expect(eaAnnualLeaveMinimum(0)).toBe(8);
    expect(eaAnnualLeaveMinimum(1)).toBe(8);
    expect(eaAnnualLeaveMinimum(2)).toBe(12);
    expect(eaAnnualLeaveMinimum(4)).toBe(12);
    expect(eaAnnualLeaveMinimum(5)).toBe(16);
  });

  it("returns s.60F sick leave minimums by tenure", () => {
    expect(eaSickLeaveMinimum(0)).toBe(14);
    expect(eaSickLeaveMinimum(1)).toBe(14);
    expect(eaSickLeaveMinimum(2)).toBe(18);
    expect(eaSickLeaveMinimum(4)).toBe(18);
    expect(eaSickLeaveMinimum(5)).toBe(22);
  });

  it("caps hospitalisation leave at 60 days inclusive of outpatient sick leave", () => {
    expect(
      eaHospitalisationRemainingDays({ usedSickDays: 10, usedHospitalisationDays: 20 }),
    ).toBe(30);
    expect(
      eaHospitalisationRemainingDays({
        usedSickDays: 14,
        usedHospitalisationDays: 40,
        pendingHospitalisationDays: 10,
      }),
    ).toBe(0);
  });
});
