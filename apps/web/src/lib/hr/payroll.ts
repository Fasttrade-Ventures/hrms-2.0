import { requireRole } from "@/lib/auth/session";
import { generateDraftPayrun } from "@/lib/payroll/generate";
import { getPayrunDetail, listPayruns, type PayrunListItem } from "@/lib/payroll/queries";
import { createClient } from "@/lib/supabase/server";
import { requireOrganizationId } from "@/lib/auth/organization-context";


export type PayrunRow = PayrunListItem;

export { generateDraftPayrun as createDraftPayrun, getPayrunDetail, listPayruns };

export async function lockPayrun(payrunId: string, actorUserId: string): Promise<void> {
  await requireRole("hr_administrator");
  const organizationId = await requireOrganizationId();
  const supabase = await createClient();

  const { data: payrun, error: fetchError } = await supabase
    .from("payroll_payruns")
    .select("status, period_year, last_edited_by, approved_by")
    .eq("id", payrunId)
    .eq("organization_id", organizationId)
    .maybeSingle();

  if (fetchError) throw new Error(fetchError.message);
  if (!payrun) throw new Error("Payrun not found.");
  if (payrun.status === "locked") return;
  if (payrun.status !== "approved") {
    throw new Error("Payrun must be approved before locking.");
  }

  const { data: org } = await supabase
    .from("organizations")
    .select("payroll_duty_segregation")
    .eq("id", organizationId)
    .maybeSingle();

  if (org?.payroll_duty_segregation) {
    if (payrun.last_edited_by === actorUserId) {
      throw new Error("Duty segregation: another user must lock this payrun.");
    }
    if (payrun.approved_by === actorUserId) {
      throw new Error("Duty segregation: the approver cannot lock this payrun.");
    }
  }

  const { error } = await supabase
    .from("payroll_payruns")
    .update({ status: "locked", locked_at: new Date().toISOString() })
    .eq("id", payrunId);

  if (error) throw new Error(error.message);

  await supabase.from("payroll_payrun_status_log").insert({
    payrun_id: payrunId,
    organization_id: organizationId,
    from_status: payrun.status,
    to_status: "locked",
    actor_user_id: actorUserId,
  });

  const { logAuditEvent } = await import("@/lib/audit/log-event");
  await logAuditEvent({
    organizationId,
    actorUserId,
    action: "payroll.payrun_locked",
    resourceType: "payroll_payrun",
    resourceId: payrunId,
    metadata: { periodYear: payrun.period_year },
  });

  const { maybeAutoSyncPayrunToBukucloud } = await import("@/lib/integrations/bukucloud/sync");
  await maybeAutoSyncPayrunToBukucloud(payrunId, actorUserId);

  const { maybeAutoPushAuPayRun } = await import("@/lib/integrations/au-payroll/sync");
  await maybeAutoPushAuPayRun(payrunId);

  const { createPayoutBatchForPayrun } = await import("@/lib/payouts/batches");
  await createPayoutBatchForPayrun(payrunId).catch(() => undefined);

  const { emitPayrollWebhook } = await import("@/lib/integrations/webhooks/emit");
  await emitPayrollWebhook(organizationId, "payroll.payrun_locked", { payrunId }, `payrun-locked:${payrunId}`);

  const { data: items } = await supabase
    .from("payroll_payrun_items")
    .select(
      "employee_id, gross_pay, pcb_wage_base, epf_employee, socso_employee, eis_employee, pcb, payroll_item_components(amount, payroll_components(code))",
    )
    .eq("payrun_id", payrunId);

  for (const item of items ?? []) {
    const { data: existing } = await supabase
      .from("payroll_ytd_balances")
      .select("ytd_gross, ytd_epf_employee, ytd_socso_employee, ytd_eis_employee, ytd_pcb, ytd_zakat")
      .eq("employee_id", item.employee_id)
      .eq("calendar_year", payrun.period_year)
      .maybeSingle();

    await supabase.from("payroll_ytd_balances").upsert(
      {
        organization_id: organizationId,
        employee_id: item.employee_id,
        calendar_year: payrun.period_year,
        // LHDN Y: remuneration subject to PCB, not gross (reimbursements and exempt items excluded).
        ytd_gross: Number(existing?.ytd_gross ?? 0) + Number(item.pcb_wage_base ?? item.gross_pay),
        ytd_epf_employee: Number(existing?.ytd_epf_employee ?? 0) + Number(item.epf_employee),
        ytd_socso_employee: Number(existing?.ytd_socso_employee ?? 0) + Number(item.socso_employee),
        ytd_eis_employee: Number(existing?.ytd_eis_employee ?? 0) + Number(item.eis_employee),
        ytd_pcb: Number(existing?.ytd_pcb ?? 0) + Number(item.pcb),
        ytd_zakat: Number(existing?.ytd_zakat ?? 0) + zakatFromComponents(item.payroll_item_components),
      },
      { onConflict: "employee_id,calendar_year" },
    );
  }
}

type ItemComponentRow = {
  amount: number | string;
  payroll_components: { code: string } | Array<{ code: string }> | null;
};

function zakatFromComponents(rows: ItemComponentRow[] | null | undefined): number {
  return (rows ?? []).reduce((total, row) => {
    const component = Array.isArray(row.payroll_components) ? row.payroll_components[0] : row.payroll_components;
    return component?.code === "DED_ZAKAT" ? total + Math.abs(Number(row.amount)) : total;
  }, 0);
}
