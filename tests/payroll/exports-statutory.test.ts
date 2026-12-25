import { describe, expect, it } from "vitest";

import {
  buildEpfFile,
  buildHrdfFile,
  buildPcbFile,
  buildSocsoFile,
  CP39_DETAIL_LENGTH,
  CP39_HEADER_LENGTH,
  lhdnNumber,
  PERKESO_ASSIST_RECORD_LENGTH,
} from "../../apps/web/src/lib/payroll/exports/statutory";
import {
  validateEpfExportRows,
  validateEpfFileContent,
  validateKwspLineLayout,
  validatePcbExportRows,
  validateSocsoFileContent,
  validateStatutoryExportRows,
} from "../../apps/web/src/lib/payroll/exports/validate";
import { getExportFixtures } from "@hrms/testkit";

const sampleRow = {
  employeeName: "Ali Ahmad",
  icNumber: "900101-01-1234",
  employeeNumber: "EMP-001",
  epfNumber: "12345678",
  socsoNumber: "SOCSO1",
  taxNumber: "IG 531367-080",
  citizenship: "citizen" as const,
  grossPay: 4000,
  epfEmployee: 440,
  epfEmployer: 520,
  socsoEmployee: 19.75,
  socsoEmployer: 69.15,
  eisEmployee: 7.9,
  eisEmployer: 7.9,
  lindungEmployee: 30.35,
  pcb: 16.75,
  hrdfEmployer: 40,
  epfWageBase: 4000,
  socsoWageBase: 4000,
  pcbWageBase: 4000,
};

const foreignRow = {
  ...sampleRow,
  employeeName: "Budi Santoso",
  icNumber: "",
  citizenship: "foreign" as const,
  passportNumber: "C 1234567",
  passportCountry: "ID",
  socsoNumber: "SSW12345",
  taxNumber: "SG 10544355-081",
  employeeNumber: "EMP-002",
  pcb: 900,
};

describe("KWSP e-Caruman Form A CSV", () => {
  const fixtures = getExportFixtures();

  it("matches the fixture line (member no, ######-##-#### IC, name, wages 2dp, ER, EE whole ringgit)", () => {
    const kwsp = fixtures.kwsp;
    const content = buildEpfFile([{ ...sampleRow, ...kwsp.row }]);
    expect(content).toBe(kwsp.expectedLine);
    expect(validateKwspLineLayout(content, kwsp.fieldCount)).toHaveLength(0);
    expect(validateEpfFileContent(content)).toHaveLength(0);
  });

  it("uses the passport for non-MyKad members and strips disallowed name characters", () => {
    const line = buildEpfFile([{ ...foreignRow, employeeName: "Ha-risz @ Haris, Jr" }]);
    expect(line).toBe("12345678,C1234567,Ha-risz @ Haris Jr,4000.00,520,440");
  });

  it("requires the employer and member numbers", () => {
    expect(validateEpfExportRows([sampleRow], "EPF123")).toHaveLength(0);
    expect(validateEpfExportRows([sampleRow], "")).toContain("Employer EPF number is required.");
    expect(validateEpfExportRows([{ ...sampleRow, epfNumber: "" }], "EPF123")[0]).toMatch(/member number/);
  });
});

describe("PERKESO combined SOCSO + EIS text file (Pekeliling Majikan 1/2026)", () => {
  const fixtures = getExportFixtures();

  it("builds 278-char records with SKBBK (LINDUNG 24 Jam) in column 11", () => {
    const perkeso = fixtures.perkeso;
    const content = buildSocsoFile([{ ...sampleRow, ...perkeso.row }], perkeso.employerCode, "2026-07");
    const line = content.split("\n")[0] ?? "";
    expect(line.length).toBe(PERKESO_ASSIST_RECORD_LENGTH);
    expect(line.length).toBe(perkeso.recordLength);
    const field = (f: { start: number; end: number }) => line.slice(f.start - 1, f.end);
    expect(field(perkeso.fields.employerCode)).toBe(perkeso.employerCode.padEnd(12));
    expect(field(perkeso.fields.icNumber)).toBe("900101011234");
    expect(field(perkeso.fields.month)).toBe(perkeso.month);
    expect(field(perkeso.fields.salaryCents)).toBe("00000000400000");
    expect(field(perkeso.fields.socsoEmployerCents)).toBe("006915");
    expect(field(perkeso.fields.socsoEmployeeCents)).toBe("001975");
    expect(field(perkeso.fields.eisEmployeeCents)).toBe("000790");
    expect(field(perkeso.fields.skbbkEmployeeCents)).toBe("003035");
    expect(validateSocsoFileContent(content, perkeso.employerCode)).toHaveLength(0);
  });

  it("uses the SOCSO foreign worker number when there is no MyKad", () => {
    const line = buildSocsoFile([foreignRow], "A12345678", "2026-07");
    expect(line.slice(32, 44)).toBe("SSW12345    ");
  });
});

describe("LHDN CP39 / e-Data PCB text file (MTD specification Exhibit 4)", () => {
  it("normalises LHDN numbers per the spec examples", () => {
    expect(lhdnNumber("E 908915-10", 10)).toBe("0090891510");
    expect(lhdnNumber("E 90002135-00", 10)).toBe("9000213500");
    expect(lhdnNumber("IG 531367-080", 11)).toBe("00531367080");
    expect(lhdnNumber("IG 10544355-081", 11)).toBe("10544355081");
  });

  it("builds the header and detail records with fixed positions", () => {
    const { fileName, content } = buildPcbFile([sampleRow, foreignRow, { ...sampleRow, pcb: 0 }], {
      employerNumber: "E 908915-10",
      year: 2026,
      month: 8,
    });
    expect(fileName).toBe("009089151008_2026.txt");
    const [header, d1, d2, extra] = content.split("\r\n");
    expect(extra).toBeUndefined();
    expect(header).toBe("H00908915100090891510202608" + "0000091675" + "00002" + "0000000000" + "00000");
    expect(header!.length).toBe(CP39_HEADER_LENGTH);
    expect(d1!.length).toBe(CP39_DETAIL_LENGTH);
    expect(d1!.slice(0, 12)).toBe("D00531367080");
    expect(d1!.slice(12, 72)).toBe("ALI AHMAD".padEnd(60));
    expect(d1!.slice(72, 84)).toBe(" ".repeat(12));
    expect(d1!.slice(84, 96)).toBe("900101011234");
    expect(d1!.slice(96, 110)).toBe(" ".repeat(14));
    expect(d1!.slice(110, 118)).toBe("00001675");
    expect(d1!.slice(118, 126)).toBe("00000000");
    expect(d1!.slice(126, 136)).toBe("EMP-001   ");
    expect(d2!.slice(84, 96)).toBe(" ".repeat(12));
    expect(d2!.slice(96, 108)).toBe("C1234567    ");
    expect(d2!.slice(108, 110)).toBe("ID");
    expect(d2!.slice(110, 118)).toBe("00090000");
  });

  it("requires the E number, tax numbers and passport details", () => {
    expect(validatePcbExportRows([sampleRow, foreignRow], "E 908915-10")).toHaveLength(0);
    expect(validatePcbExportRows([sampleRow], "")[0]).toMatch(/LHDN employer number/);
    expect(validatePcbExportRows([{ ...sampleRow, taxNumber: "" }], "E1")[0]).toMatch(/Income tax number/);
    expect(validatePcbExportRows([{ ...foreignRow, passportCountry: "" }], "E1")[0]).toMatch(/Passport/);
  });
});

describe("HRDF levy worksheet and row validation", () => {
  it("lists levied employees with a total", () => {
    const lines = buildHrdfFile([sampleRow, { ...sampleRow, hrdfEmployer: 0 }]).split("\n");
    expect(lines).toEqual([
      "Employee No,Employee Name,IC / Passport,Monthly Wages,HRD Levy",
      'EMP-001,"Ali Ahmad",900101-01-1234,4000.00,40.00',
      "TOTAL,,,,40.00",
    ]);
  });

  it("accepts passport holders without a MyKad", () => {
    expect(validateStatutoryExportRows([sampleRow, { ...foreignRow, icNumber: "A1234567" }])).toHaveLength(0);
  });
});
