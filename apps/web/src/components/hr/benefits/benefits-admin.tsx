"use client";

import { useCallback, useState } from "react";

import { DetailCard, DetailPage } from "@/components/employee/detail";
import { Plus } from "@/components/portal/product-icons";
import "@/components/learning/learning.css";
import "@/components/forms/forms.css";
import { formatRinggit } from "@/lib/benefits/plan-rules";
import type { BenefitsAdminData } from "@/lib/benefits/service";

import { PerkDialog } from "./perk-dialog";
import { PlanDialog } from "./plan-dialog";

export function BenefitsAdmin({ data }: { data: BenefitsAdminData }) {
  // null = closed, "new" = creating, otherwise the id being edited.
  const [planTarget, setPlanTarget] = useState<string | null>(null);
  const [perkTarget, setPerkTarget] = useState<string | null>(null);

  const closePlan = useCallback(() => setPlanTarget(null), []);
  const closePerk = useCallback(() => setPerkTarget(null), []);
  const onPlanSaved = useCallback((planId: string) => setPlanTarget(planId), []);

  const selectedPlan =
    planTarget && planTarget !== "new"
      ? (data.plans.find((plan) => plan.id === planTarget) ?? null)
      : null;
  const selectedPerk =
    perkTarget && perkTarget !== "new"
      ? (data.perks.find((perk) => perk.id === perkTarget) ?? null)
      : null;

  const planDialogReady = planTarget === "new" || selectedPlan !== null;

  return (
    <DetailPage
      subtitle="Manage company benefit plans, enrollments, and staff perks."
      title="Benefits"
    >
      <div className="tl-rail">
        <DetailCard title="Benefit plans">
          {data.plans.length === 0 ? (
            <p className="lr-note">
              No benefit plans yet. Add medical, dental or insurance plans here.
            </p>
          ) : null}
          {data.plans.map((plan) => (
            <div className="lr-row" key={plan.id}>
              <div className="lr-main">
                <b>{plan.name}</b>
                <small>
                  {plan.provider || "No provider"} · Limit {formatRinggit(plan.annualLimit)} ·{" "}
                  {plan.currentEnrolled} enrolled
                  {plan.active ? "" : " · Hidden from staff"}
                </small>
              </div>
              <span className="lr-chip" data-status={plan.active ? "Complete" : "In progress"}>
                {plan.category}
              </span>
              <button className="tl-outline" onClick={() => setPlanTarget(plan.id)} type="button">
                Manage
              </button>
            </div>
          ))}
        </DetailCard>

        <DetailCard title="Company perks">
          {data.perks.length === 0 ? <p className="lr-note">No company perks yet.</p> : null}
          {data.perks.map((perk) => (
            <div className="lr-row" key={perk.id}>
              <div className="lr-main">
                <b>{perk.title}</b>
                <small>
                  {perk.category}
                  {perk.discountText ? ` · ${perk.discountText}` : ""}
                  {perk.promoCode ? ` · Code: ${perk.promoCode}` : ""}
                </small>
              </div>
              <span className="lr-chip" data-status={perk.active ? "Complete" : "In progress"}>
                {perk.active ? "Visible" : "Hidden"}
              </span>
              <button className="tl-outline" onClick={() => setPerkTarget(perk.id)} type="button">
                Edit
              </button>
            </div>
          ))}
        </DetailCard>
      </div>

      <div className="tl-rail">
        <DetailCard highlight title="Quick actions">
          <div className="lr-form">
            <button className="tl-primary" onClick={() => setPlanTarget("new")} type="button">
              <Plus /> New benefit plan
            </button>
            <button className="tl-outline" onClick={() => setPerkTarget("new")} type="button">
              <Plus /> Add company perk
            </button>
          </div>
        </DetailCard>
      </div>

      {planDialogReady ? (
        <PlanDialog
          close={closePlan}
          employees={data.employees}
          enrollments={
            selectedPlan ? data.enrollments.filter((e) => e.planId === selectedPlan.id) : []
          }
          key={planTarget ?? "none"}
          onSaved={onPlanSaved}
          plan={selectedPlan}
          today={data.today}
        />
      ) : null}

      {perkTarget === "new" || selectedPerk ? (
        <PerkDialog close={closePerk} key={perkTarget ?? "none"} perk={selectedPerk} />
      ) : null}
    </DetailPage>
  );
}
