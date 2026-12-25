import { describe, expect, it } from "vitest";

import {
  aggregateAnnualIncome,
  applyOpeningBalance,
  buildBorangESummary,
  buildCp8dTxt,
  cp8dEndDate,
  type YearEndEmployee,
} from "../../apps/web/src/lib/payroll/exports/year-end";

const month = (overrides: Partial<{ basic: number; bonus: number; pcb: number }> = {}) => ({
  epfEmployee: 550,
  socsoEmployee: 24.75,
  eisEmployee: 9.9,
  pcb: overrides.pcb ?? 120,
  components: [
    { code: "BASIC", componentType: "earning", isPcb: true, amount: overrides.basic ?? 5000 },
    { code: "ALLOW_TRANSPORT", componentType: "earning", isPcb: true, amount: 200 },
    { code: "ALLOW_PARKING", componentType: "earning", isPcb: false, amount: 100 },
    { code: "CLAIM_REIMB", componentType: "earning", isPcb: false, amount: 80 },
    { code: "BONUS", componentType: "earning", isPcb: true, amount: overrides.bonus ?? 0 },
    { code: "DED_UNPAID_LEAVE", componentType: "deduction", isPcb: true, amount: 0 },
    { code: "DED_ZAKAT", componentType: "deduction", isPcb: false, amount: 50 },
    { code: "DED_EPF", componentType: "deduction", isPcb: false, amount: 550 },
  ],
});

describe("EA / CP8D annual income aggregation", () => {
  it("groups taxable earnings into EA heads and keeps exempt and reimbursements out", () => {
    const income = aggregateAnnualIncome([month(), month({ bonus: 3000 }), month({ basic: 4500 })]);
    expect(income.salary).toBe(14500);
    expect(income.allowances).toBe(600);
    expect(income.feesCommissionBonus).toBe(3000);
    expect(income.totalRemuneration).toBe(18100);
    expect(income.taxExempt).toBe(300);
    expect(income.epfEmployee).toBe(1650);
    expect(income.mtd).toBe(360);
    expect(income.zakatSalary).toBe(150);
  });

  it("nets unpaid leave against salary", () => {
    const m = month();
    m.components = m.components.map((c) => (c.code === "DED_UNPAID_LEAVE" ? { ...c, amount: 161.29 } : c));
    expect(aggregateAnnualIncome([m]).salary).toBe(4838.71);
  });

  it("adds opening YTD balances entered for months before go-live", () => {
    const income = applyOpeningBalance(aggregateAnnualIncome([month()]), {
      gross: 15600,
      epf: 1650,
      socso: 74.25,
      eis: 29.7,
      pcb: 360,
      zakat: 0,
    });
    expect(income.totalRemuneration).toBe(15600);
    expect(income.salary).toBe(15400);
    expect(income.mtd).toBe(360);
  });
});

const employee: YearEndEmployee = {
  employeeId: "e1",
  employeeNumber: "EMP001",
  employeeName: "Ali bin Ahmad",
  jobTitle: "Engineer",
  icNumber: "730510-12-5580",
  passportNumber: "",
  taxNumber: "IG 03770324020",
  epfNumber: "12345678",
  socsoNumber: "",
  citizenship: "citizen",
  joinDate: "2020-01-01",
  lastWorkingDate: null,
  contractEndDate: null,
  dateOfBirth: "1973-05-10",
  employmentType: "full_time",
  pcbCategory: 3,
  childCount: 1,
  childRelief: 2000,
  tp1Reliefs: 2200,
  tp1Zakat: 1400.3,
  bikAmount: 0,
  livingAccommodation: 0,
  esosBenefit: 0,
  taxBorneByEmployer: 0,
  income: {
    salary: 45800.7,
    feesCommissionBonus: 4200,
    allowances: 0,
    gratuity: 0,
    arrearsPriorYears: 0,
    compensation: 0,
    totalRemuneration: 50000.7,
    taxExempt: 445.6,
    epfEmployee: 3600.9,
    socsoEmployee: 120.4,
    eisEmployee: 30.5,
    mtd: 2555.25,
    cp38: 1822.63,
    zakatSalary: 1700.2,
  },
};

describe("LHDN C.P.8D text file (Pin. 2025 layout)", () => {
  it("writes the 22 pipe-delimited fields like the LHDN example", () => {
    const { fileName, content } = buildCp8dTxt([employee], { employerNumber: "E 2900030000", calendarYear: 2025 });
    expect(fileName).toBe("P2900030000_2025.txt");
    expect(content).toBe(
      "Ali bin Ahmad|03770324020|730510125580|3|2|10-05-2033|2|1|2000|50000||||445|2200|1400.30|3600|1700.20|2555.25|1822.63||150",
    );
    expect(content.split("|")).toHaveLength(22);
  });

  it("uses the passport, or twelve zeros, when there is no MyKad", () => {
    const foreign = { ...employee, icNumber: "", citizenship: "foreign" as const, passportNumber: "A2855084" };
    expect(buildCp8dTxt([foreign], { employerNumber: "1", calendarYear: 2025 }).content.split("|")[2]).toBe("A2855084");
    const none = { ...foreign, passportNumber: "" };
    expect(buildCp8dTxt([none], { employerNumber: "1", calendarYear: 2025 }).content.split("|")[2]).toBe("000000000000");
  });

  it("reports the termination date when the employee left in the year", () => {
    expect(cp8dEndDate({ lastWorkingDate: "2025-08-31", dateOfBirth: "1973-05-10" }, 2025)).toBe("31-08-2025");
    expect(cp8dEndDate({ lastWorkingDate: null, dateOfBirth: null }, 2025)).toBe("");
    expect(
      cp8dEndDate({ lastWorkingDate: null, contractEndDate: "2028-03-15", dateOfBirth: "1962-01-10" }, 2026),
    ).toBe("15-03-2028");
  });

  it("summarises Borang E totals", () => {
    const summary = buildBorangESummary([employee, { ...employee, joinDate: "2025-03-01", income: { ...employee.income, mtd: 0 } }], 2025);
    expect(summary.employeeCount).toBe(2);
    expect(summary.employeesSubjectToMtd).toBe(1);
    expect(summary.employeesCommenced).toBe(1);
    expect(summary.totalMtd).toBe(2555.25);
  });
});
