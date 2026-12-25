import Link from "next/link";
import { redirect } from "next/navigation";

import { DetailPage, DetailCard, DetailMetric, Fact } from "@/components/employee/detail";
import { StatementPreview } from "@/components/employee/detail-review";
import { VisibilityIcon } from "@/components/employee/profile-review";
import { DollarSign, FileText } from "@/components/portal/product-icons";
import { workplaceDate } from "@/components/employee/workplace";
import { getCurrentEmployeeDetail } from "@/lib/employees/self";

import { getPayslip } from "@/lib/employee/payslips";
import { requireModule } from "@/lib/entitlements";
import { formatMoney } from "@/lib/money";

export default async function PayslipDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ itemId: string }>;
  searchParams: Promise<{ hidden?: string }>;
}) {
  await requireModule("payroll");
  const { itemId } = await params;
  const [payslip, employee] = await Promise.all([getPayslip(itemId), getCurrentEmployeeDetail()]);

  if (!payslip) {
    redirect(`/unauthorized?from=/employee/payslips/${itemId}`);
  }

  const showStatutory = payslip.country === "MY";
  const hidden = (await searchParams).hidden === "1";
  const money = (amount: number) => (hidden ? "••••••" : formatMoney(amount, payslip.currency));

  // Older statements may lack component rows. Never add a statutory deduction twice.
  const deductions = [...payslip.components.deductions];
  const employer = [...payslip.components.employer];
  function include(rows: typeof deductions, code: string, name: string, amount: number) {
    if (!rows.some((row) => row.code === code)) rows.push({ name, code, amount });
  }
  if (showStatutory) {
    include(deductions, "DED_EPF", "EPF", payslip.epfEmployee);
    include(deductions, "DED_SOCSO", "SOCSO", payslip.socsoEmployee);
    include(deductions, "DED_EIS", "EIS", payslip.eisEmployee);
    include(deductions, "DED_PCB", "PCB", payslip.pcb);
    include(employer, "ER_EPF", "EPF", payslip.epfEmployer);
    include(employer, "ER_SOCSO", "SOCSO", payslip.socsoEmployer);
    include(employer, "ER_EIS", "EIS", payslip.eisEmployer);
  } else {
    include(deductions, "DED_PAYG", "PAYG", payslip.paygWithholding);
    include(
      employer,
      "ER_SUPER",
      payslip.superFundName ? `Super · ${payslip.superFundName}` : "Super",
      payslip.superGuarantee,
    );
  }
  const total = (Math.round(payslip.grossPay * 100) - Math.round(payslip.netPay * 100)) / 100;
  const lines = (rows: Array<{ code: string; name: string; amount: number; hours?: number | null; rate?: number | null }>) =>
    rows.map((row, i) => (
      <Fact
        key={`${row.code}-${i}`}
        label={
          row.hours != null && row.rate != null
            ? `${row.name} · ${row.hours.toFixed(2)} h × ${money(row.rate)}`
            : row.name
        }
      >
        {money(row.amount)}
      </Fact>
    ));
  const statement = (
    <>
      {employee && (
        <>
          <Fact label="Employee">{employee.fullName}</Fact>
          <Fact label="Employee no.">{employee.employeeNumber}</Fact>
        </>
      )}
      {payslip.companyName && <Fact label="Employer">{payslip.companyName}</Fact>}
      {payslip.companyAddress && <Fact label="Employer address">{payslip.companyAddress}</Fact>}
      <Fact label="Pay period">{payslip.periodLabel}</Fact>
      {payslip.wagePeriodStart && payslip.wagePeriodEnd && (
        <Fact label="Wage period">
          {payslip.wagePeriodStart} – {payslip.wagePeriodEnd}
        </Fact>
      )}
      {payslip.payDate && <Fact label="Payment date">{payslip.payDate}</Fact>}
      {payslip.country === "AU" && payslip.abn && <Fact label="ABN">{payslip.abn}</Fact>}
      {payslip.country === "MY" && payslip.employerEpfNumber && (
        <Fact label="Employer EPF no.">{payslip.employerEpfNumber}</Fact>
      )}
      {payslip.country === "MY" && payslip.employerSocsoCode && (
        <Fact label="Employer SOCSO no.">{payslip.employerSocsoCode}</Fact>
      )}
      {payslip.country === "MY" && payslip.employerLhdnNumber && (
        <Fact label="Employer LHDN no.">{payslip.employerLhdnNumber}</Fact>
      )}
      {payslip.country === "MY" && payslip.employerHrdfNumber && (
        <Fact label="HRD Corp no.">{payslip.employerHrdfNumber}</Fact>
      )}
      {payslip.lockedAt && <Fact label="Finalized">{workplaceDate(payslip.lockedAt)}</Fact>}
    </>
  );
  const earnings = (
    <>
      {lines(payslip.components.earnings)}
      <Fact label="Gross pay">{money(payslip.grossPay)}</Fact>
    </>
  );
  const costs = (
    <>
      {lines(deductions)}
      <Fact label="Total deductions">{money(total)}</Fact>
    </>
  );
  return (
    <DetailPage
      back={["Back to Payslips", hidden ? "/employee/payslips?hidden=1" : "/employee/payslips"]}
      title={payslip.periodLabel}
      subtitle={["Monthly payslip", employee?.fullName].filter(Boolean).join(" · ")}
      action={
        <Link
          className="tl-outline"
          scroll={false}
          replace
          href={`/employee/payslips/${itemId}${hidden ? "" : "?hidden=1"}`}
        >
          <VisibilityIcon hidden={hidden} />
          {hidden ? "Show amounts" : "Hide amounts"}
        </Link>
      }
    >
      <div className="tl-rail">
        <DetailMetric label="Take-home pay" icon={<DollarSign />} value={money(payslip.netPay)}>
          Gross pay minus employee deductions
        </DetailMetric>
        <DetailCard title="Earnings">{earnings}</DetailCard>
        <DetailCard title="Employee deductions">{costs}</DetailCard>
      </div>
      <div className="tl-rail">
        <DetailCard title="Statement" icon={<FileText />}>
          {statement}
          <StatementPreview key={String(hidden)} title={`${payslip.periodLabel} payslip`}>
            {statement}
            <h3 className="ed-rule">Earnings</h3>
            {earnings}
            <h3 className="ed-rule">Employee deductions</h3>
            {costs}
            <Fact label="Take-home pay">{money(payslip.netPay)}</Fact>
            <h3 className="ed-rule">Employer contributions</h3>
            {lines(employer)}
          </StatementPreview>
        </DetailCard>
        <DetailCard title="Employer contributions">
          {lines(employer)}
          <p className="ed-copy ed-rule">
            These amounts are paid by your employer, not deducted from your salary.
          </p>
        </DetailCard>
      </div>
    </DetailPage>
  );
}
