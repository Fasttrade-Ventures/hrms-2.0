import { PayslipsView } from "@/components/employee/payslips-view";
import { getPayslipCurrency, listPayslips } from "@/lib/employee/payslips";
import { requireModule } from "@/lib/entitlements";

export default async function Page({ searchParams }: { searchParams: Promise<{ hidden?: string }> }) {
  await requireModule("payroll");
  const [payslips, currency] = await Promise.all([listPayslips(), getPayslipCurrency()]);
  return <PayslipsView payslips={payslips} currency={currency} initiallyHidden={(await searchParams).hidden === "1"} />;
}
