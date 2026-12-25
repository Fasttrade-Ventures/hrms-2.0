import { describe, expect, it, vi } from "vitest";

import { generatePayslipPdf } from "../../apps/web/src/lib/payroll/pdf";

describe("generatePayslipPdf", () => {
  it("generates a valid basic PDF string buffer containing payslip details", () => {
    const pdfBuffer = generatePayslipPdf({
      employeeName: "John Doe",
      employeeNumber: "EMP-001",
      periodLabel: "August 2026",
      grossPay: 5000,
      netPay: 4200,
      epfEmployee: 550,
      epfEmployer: 650,
      socsoEmployee: 24,
      socsoEmployer: 85,
      eisEmployee: 7.9,
      eisEmployer: 7.9,
      pcb: 150,
    });

    expect(pdfBuffer).toBeInstanceOf(Uint8Array);
    expect(pdfBuffer.length).toBeGreaterThan(0);

    const pdfStr = new TextDecoder().decode(pdfBuffer);
    expect(pdfStr).toContain("%PDF-1.4");
    expect(pdfStr).toContain("John Doe");
    expect(pdfStr).toContain("EMP-001");
    expect(pdfStr).toContain("August 2026");
    expect(pdfStr).toContain("RM 5000.00");
    expect(pdfStr).toContain("RM 4200.00");
    expect(pdfStr).toContain("(EPF)");
    expect(pdfStr).toContain("(PCB (Tax))");
    expect(pdfStr).toContain("%%EOF");
  });

  it("prints PAYG and employer super on an Australian payslip", () => {
    const pdfBuffer = generatePayslipPdf({
      country: "AU",
      employeeName: "Alex Chen",
      employeeNumber: "E1",
      periodLabel: "December 2026",
      grossPay: 1000,
      netPay: 920,
      epfEmployee: 0,
      epfEmployer: 0,
      socsoEmployee: 0,
      socsoEmployer: 0,
      eisEmployee: 0,
      eisEmployer: 0,
      pcb: 0,
      paygWithholding: 80,
      superGuarantee: 120,
    });
    const pdfStr = new TextDecoder().decode(pdfBuffer);
    expect(pdfStr).toContain("(PAYG)");
    expect(pdfStr).toContain("Super \\(employer\\)");
    expect(pdfStr).toContain("A$80.00");
    expect(pdfStr).toContain("A$120.00");
    expect(pdfStr).not.toContain("(EPF)");
    expect(pdfStr).not.toContain("(PCB");
  });

  it("prints organization name, actual pay date, and itemised earnings and deductions", () => {
    const pdfBuffer = generatePayslipPdf({
      companyName: "Hirix Sdn Bhd",
      payDate: "2026-12-31",
      employeeName: "Aisyah Rahman",
      employeeNumber: "MY-001",
      periodLabel: "December 2026",
      grossPay: 5300,
      netPay: 4400,
      epfEmployee: 583,
      epfEmployer: 689,
      socsoEmployee: 24.75,
      socsoEmployer: 86.65,
      eisEmployee: 10.6,
      eisEmployer: 10.6,
      pcb: 120,
      earnings: [
        { label: "Basic Salary", amount: 5000 },
        { label: "Overtime Pay", amount: 300 },
      ],
      deductions: [{ label: "Unpaid Leave", amount: 161.65 }],
    });
    const pdfStr = new TextDecoder().decode(pdfBuffer);
    expect(pdfStr).toContain("(HIRIX SDN BHD)");
    expect(pdfStr).not.toContain("FASTTRADE VENTURES");
    expect(pdfStr).toContain("(31/12/2026)");
    expect(pdfStr).toContain("(Overtime Pay)");
    expect(pdfStr).toContain("RM 300.00");
    expect(pdfStr).toContain("(Unpaid Leave)");
    expect(pdfStr).toContain("RM 161.65");
  });

  it("prints Malaysian wage-period dates", () => {
    const pdfStr = new TextDecoder().decode(
      generatePayslipPdf({
        employeeName: "Aisyah Rahman",
        employeeNumber: "MY-001",
        periodLabel: "December 2026",
        wagePeriodStart: "2026-12-01",
        wagePeriodEnd: "2026-12-31",
        grossPay: 5000,
        netPay: 4200,
        epfEmployee: 550,
        epfEmployer: 650,
        socsoEmployee: 24,
        socsoEmployer: 85,
        eisEmployee: 7.9,
        eisEmployer: 7.9,
        pcb: 150,
      }),
    );
    expect(pdfStr).toContain("01/12/2026 - 31/12/2026");
  });
});
