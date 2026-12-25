import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ requireRole: vi.fn() }));
vi.mock("@/lib/auth/organization-context", () => ({ requireOrganizationId: vi.fn() }));

import { generatePayslipPdf } from "../../apps/web/src/lib/payroll/pdf";
import { payslipEmployerDetails } from "../../apps/web/src/lib/payroll/payslip-employer";
import { statutoryGapsFor } from "../../apps/web/src/lib/payroll/statutory-precheck";

describe("PS-2 Malaysian payslip employer details", () => {
  it("prints address, wage period and employer registration numbers", () => {
    const pdf = new TextDecoder().decode(
      generatePayslipPdf({
        companyName: "Hirix MY Compliance Test Sdn Bhd",
        companyAddress: "Level 10, Menara Test, Kuala Lumpur",
        payDate: "2026-12-31",
        wagePeriodStart: "2026-12-01",
        wagePeriodEnd: "2026-12-31",
        employerEpfNumber: "12345678",
        employerSocsoCode: "A1234567",
        employerLhdnNumber: "E 90891510",
        employerHrdfNumber: "HRD001",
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
      }),
    );
    expect(pdf).toContain("Level 10, Menara Test, Kuala Lumpur");
    expect(pdf).toContain("01/12/2026 - 31/12/2026");
    expect(pdf).toContain("EPF 12345678");
    expect(pdf).toContain("SOCSO A1234567");
    expect(pdf).toContain("LHDN E 90891510");
    expect(pdf).toContain("HRD Corp HRD001");
  });

  it("does not print Malaysian employer numbers on an Australian payslip", () => {
    const pdf = new TextDecoder().decode(
      generatePayslipPdf({
        country: "AU",
        companyName: "Hirix AU",
        companyAddress: "1 George Street, Sydney",
        wagePeriodStart: "2026-12-01",
        wagePeriodEnd: "2026-12-31",
        employerEpfNumber: "12345678",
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
      }),
    );
    expect(pdf).toContain("1 George Street, Sydney");
    expect(pdf).toContain("01/12/2026 - 31/12/2026");
    expect(pdf).not.toContain("EPF 12345678");
    expect(pdf).toContain("(PAYG)");
  });

  it("prefers the branch address over the organisation address", () => {
    expect(
      payslipEmployerDetails(
        { name: "Org", company_address: "Org address" },
        { address: "Branch address", epf_employer_number: "1" },
      ).companyAddress,
    ).toBe("Branch address");
  });
});

describe("CP8D retirement date precheck", () => {
  it("warns when staff over 60 have no contract end date", () => {
    expect(
      statutoryGapsFor({
        date_of_birth: "1960-01-01",
        citizenship: "citizen",
        ic_number: "600101145678",
        contract_end_date: null,
      }),
    ).toContain("Contract end / retirement date (CP8D field 6 for staff over 60)");
    expect(
      statutoryGapsFor({
        date_of_birth: "1960-01-01",
        citizenship: "citizen",
        ic_number: "600101145678",
        contract_end_date: "2028-01-01",
      }),
    ).toEqual([]);
  });
});
