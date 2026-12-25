import {
  buildStpPayEvent,
  buildSuperContributionCsv,
  paydaySuperDueDate,
  serializeStpPayEvent,
  stpEarningBuckets,
  type StpPayee,
} from "@hrms/domain";

import { requireOrganizationId } from "@/lib/auth/organization-context";
import { requireRole } from "@/lib/auth/session";
import { requireModule } from "@/lib/entitlements";
import { assertAustralianOrganization } from "@/lib/payroll/exports/country-guard";
import { createClient } from "@/lib/supabase/server";

function one<T>(value: T | T[] | null | undefined): T | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

function dateOnly(value: unknown): string {
  return String(value ?? "").slice(0, 10);
}

export type AuComplianceFiles = {
  stpJson: string;
  superCsv: string;
};

/**
 * Builds the Hirix STP pay event and super contribution file for one locked Australian pay run.
 * Neither file is sent to the ATO.
 */
export async function loadLockedAuPayRunFiles(payrunId: string): Promise<AuComplianceFiles> {
  await requireModule("payroll");
  await requireRole("hr_administrator");
  await assertAustralianOrganization();
  if (!payrunId) throw new Error("Choose a pay run.");

  const organizationId = await requireOrganizationId();
  const supabase = await createClient();

  const { data: organization, error: orgError } = await supabase
    .from("organizations")
    .select("abn")
    .eq("id", organizationId)
    .maybeSingle();
  if (orgError) throw new Error(orgError.message);

  const { data: payrun, error: payrunError } = await supabase
    .from("payroll_payruns")
    .select("id, status, earning_period_start, earning_period_end, pay_date")
    .eq("id", payrunId)
    .eq("organization_id", organizationId)
    .maybeSingle();
  if (payrunError) throw new Error(payrunError.message);
  if (!payrun) throw new Error("Pay run not found.");
  if (payrun.status !== "locked") {
    throw new Error("Lock the pay run before downloading these files.");
  }

  const { data: items, error: itemsError } = await supabase
    .from("payroll_payrun_items")
    .select(
      `id, gross_pay, payg_withholding, super_guarantee, ordinary_time_earnings,
       employees(employee_number, last_working_date, employee_profiles(tax_number, employment_basis, tax_free_threshold, study_loan, payg_scale, super_fund_name, super_usi, super_member_number, bsb, bank_account_number)),
       payroll_item_components(amount, payroll_components(code, name))`,
    )
    .eq("payrun_id", payrunId)
    .eq("organization_id", organizationId);
  if (itemsError) throw new Error(itemsError.message);

  const payees: StpPayee[] = (items ?? []).map((item) => {
    const employee = one(item.employees);
    const profile = one(employee?.employee_profiles ?? null);
    const employeeNumber = String(employee?.employee_number ?? "").trim();
    const basis = profile?.employment_basis;
    if (basis !== "full_time" && basis !== "part_time" && basis !== "casual") {
      throw new Error(
        `Set an employment basis for ${employeeNumber || "this employee"} before downloading the STP file.`,
      );
    }
    const lines = (item.payroll_item_components ?? []).map((row) => {
      const component = one(row.payroll_components);
      return {
        code: String(component?.code ?? ""),
        name: String(component?.name ?? ""),
        amount: Number(row.amount ?? 0),
      };
    });
    const buckets = stpEarningBuckets(lines);
    return {
      employeeNumber,
      taxFileNumber: String(profile?.tax_number ?? ""),
      employmentBasis: basis,
      taxFreeThreshold: Boolean(profile?.tax_free_threshold),
      studyLoan: Boolean(profile?.study_loan),
      paygScale: String(profile?.payg_scale ?? "standard"),
      ordinaryTimeEarnings: Number(item.ordinary_time_earnings ?? 0),
      overtime: buckets.overtime,
      allowances: buckets.allowances,
      paidLeave: buckets.paidLeave,
      paidLeaveAnnual: buckets.paidLeaveAnnual,
      paidLeaveOther: buckets.paidLeaveOther,
      salarySacrifice: buckets.salarySacrifice,
      lumpSum: buckets.lumpSum,
      gross: Number(item.gross_pay ?? 0),
      paygWithholding: Number(item.payg_withholding ?? 0),
      superGuarantee: Number(item.super_guarantee ?? 0),
      superFundName: String(profile?.super_fund_name ?? ""),
      superUsi: String(profile?.super_usi ?? ""),
      superMemberNumber: String(profile?.super_member_number ?? ""),
      bsb: String(profile?.bsb ?? ""),
      bankAccountNumber: String(profile?.bank_account_number ?? ""),
      incomeType:
        profile?.payg_scale === "working_holiday_maker" ||
        profile?.payg_scale === "working_holiday_maker_no_tfn"
          ? "WHM"
          : "SAW",
      cessationDate: employee?.last_working_date ? String(employee.last_working_date).slice(0, 10) : null,
    };
  });

  const event = buildStpPayEvent({
    payerAbn: String(organization?.abn ?? ""),
    periodStart: dateOnly(payrun.earning_period_start),
    periodEnd: dateOnly(payrun.earning_period_end),
    payees,
  });

  return {
    stpJson: serializeStpPayEvent(event),
    superCsv: buildSuperContributionCsv(
      payees.map((payee) => ({
        employeeNumber: payee.employeeNumber,
        superFundName: payee.superFundName,
        superUsi: payee.superUsi,
        superMemberNumber: payee.superMemberNumber,
        ordinaryTimeEarnings: payee.ordinaryTimeEarnings,
        superGuarantee: payee.superGuarantee,
        payDate: dateOnly(payrun.pay_date ?? payrun.earning_period_end),
        contributionDueDate: paydaySuperDueDate(dateOnly(payrun.pay_date ?? payrun.earning_period_end)),
      })),
    ),
  };
}
