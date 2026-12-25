import { describe, expect, it } from "vitest";

import {
  epfContributableWage,
  epfEmployee,
  epfEmployer,
  epfSchedulePart,
  epfThirdSchedule,
  eisEmployee,
  eisEmployer,
  hrdfLevy,
  hrdfLevyIssues,
  hrdfRequiredRate,
  isEisCovered,
  isLindungCovered,
  lindungEmployeeContribution,
  statutoryAgeForMonth,
} from "./malaysia-statutory";
import { money } from "../money";

describe("malaysia statutory", () => {
  it("EIS at 4000 uses bracket assumed wage", () => {
    expect(eisEmployee(money(4000), true).toNumber()).toBe(7.9);
    expect(eisEmployer(money(4000), true).toNumber()).toBe(7.9);
  });

  it("EIS lowest bands use the official sen amounts", () => {
    expect(eisEmployee(money(25), true).toNumber()).toBe(0.05);
    expect(eisEmployee(money(180), true).toNumber()).toBe(0.35);
  });

  it("keeps the legacy RM50 rounding helper for migration reconciliation", () => {
    expect(epfContributableWage(money(6955), "ceil_rm50").toNumber()).toBe(7000);
    expect(epfEmployee(money(7000), 12).toNumber()).toBe(840);
    expect(epfEmployer(money(7000), 13).toNumber()).toBe(910);
  });

  it("EPF Third Schedule Part A uses RM20 bands up to RM5,000 and RM100 bands above", () => {
    expect(epfThirdSchedule({ wage: money(1710), part: "A" })).toEqual({ employee: money(190), employer: money(224) });
    expect(epfThirdSchedule({ wage: money(5000.01), part: "A" })).toEqual({ employee: money(561), employer: money(612) });
    expect(epfThirdSchedule({ wage: money(25000), part: "A" })).toEqual({ employee: money(2750), employer: money(3000) });
  });

  it("keeps the 13% employer rate when only a bonus lifts wages above RM5,000", () => {
    const result = epfThirdSchedule({ wage: money(15000), part: "A", normalWage: money(5000) });
    expect(result.employer.toNumber()).toBe(1950);
  });

  it("selects Parts C, E and F by citizenship and age", () => {
    expect(epfSchedulePart("citizen", 61)).toBe("E");
    expect(epfSchedulePart("pr", 61)).toBe("C");
    expect(epfSchedulePart("foreign", 30)).toBe("F");
    expect(epfThirdSchedule({ wage: money(5000), part: "E" })).toEqual({ employee: money(0), employer: money(200) });
    expect(epfThirdSchedule({ wage: money(1700), part: "F" })).toEqual({ employee: money(34), employer: money(34) });
  });

  it("changes age-based rates the month after the 60th birthday", () => {
    expect(statutoryAgeForMonth("1966-03-10", "2026-03-31")).toBe(59);
    expect(statutoryAgeForMonth("1966-03-10", "2026-04-30")).toBe(60);
  });

  it("EIS covers citizens and PR aged 18 to 59 only", () => {
    expect(isEisCovered({ citizenship: "citizen", age: 30, profileEligible: true })).toBe(true);
    expect(isEisCovered({ citizenship: "foreign", age: 30, profileEligible: true })).toBe(false);
    expect(isEisCovered({ citizenship: "pr", age: 60, profileEligible: true })).toBe(false);
    expect(isEisCovered({ citizenship: "citizen", age: 17, profileEligible: true })).toBe(false);
    expect(isEisCovered({ citizenship: "citizen", age: 30, profileEligible: true, domesticWorker: true })).toBe(
      false,
    );
  });

  it("LINDUNG 24 Jam starts June 2026; Malaysians may opt out from July, foreign workers may not", () => {
    expect(isLindungCovered({ citizenship: "citizen", optedOut: false, asOf: "2026-05-31" })).toBe(false);
    expect(isLindungCovered({ citizenship: "citizen", optedOut: true, asOf: "2026-06-30" })).toBe(true);
    expect(isLindungCovered({ citizenship: "citizen", optedOut: true, asOf: "2026-07-31" })).toBe(false);
    expect(isLindungCovered({ citizenship: "foreign", optedOut: true, asOf: "2026-07-31" })).toBe(true);
    expect(lindungEmployeeContribution(money(8000), "2026-07-31").toNumber()).toBe(44.65);
    expect(lindungEmployeeContribution(money(1700), "2026-07-31").toNumber()).toBe(12.35);
  });

  it("HRDF levy is charged on Malaysian employees only, to the sen", () => {
    expect(hrdfLevy(money(3333.33), 0.01, "citizen").toNumber()).toBe(33.33);
    expect(hrdfLevy(money(3000), 0.01, "foreign").toNumber()).toBe(0);
  });
});

describe("HRD Corp levy rate by Malaysian headcount", () => {
  it("requires 1% from 10 employees and 0.5% from 5 to 9", () => {
    expect(hrdfRequiredRate(4)).toBeNull();
    expect(hrdfRequiredRate(5)).toBe(0.005);
    expect(hrdfRequiredRate(9)).toBe(0.005);
    expect(hrdfRequiredRate(10)).toBe(0.01);
  });

  it("reports branches with the levy off or below the required rate", () => {
    const branches = [
      { name: "HQ", hrdfEnabled: true, hrdfRate: 0.01 },
      { name: "Penang", hrdfEnabled: false, hrdfRate: 0.01 },
      { name: "Johor", hrdfEnabled: true, hrdfRate: 0.005 },
    ];
    expect(hrdfLevyIssues(12, branches)).toEqual([
      "Penang: HRD Corp levy is off, but 12 Malaysian employees require 1%.",
      "Johor: HRD Corp levy is 0.5%, below the 1% required for 12 Malaysian employees.",
    ]);
    expect(hrdfLevyIssues(6, branches)).toEqual(["Penang: HRD Corp levy is off, but 6 Malaysian employees require 0.5%."]);
    expect(hrdfLevyIssues(3, branches)).toEqual([]);
  });
});
