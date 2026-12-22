"use client";

import { useMemo, useState } from "react";

import { DetailCard, DetailPage } from "@/components/employee/detail";
import { TimeDialog } from "@/components/employee/time-leave";
import { WorkplaceSearch } from "@/components/employee/workplace";
import "@/components/portal/field-grid.css";
import "@/components/learning/learning.css";
import "@/components/forms/forms.css";
import { formatBenefitDate, formatRinggit } from "@/lib/benefits/plan-rules";
import type { StaffBenefit, StaffBenefitPlan } from "@/lib/benefits/service";

const ALL = "All";

export function EmployeeBenefits({
  plans,
  perks,
}: {
  plans: StaffBenefitPlan[];
  perks: StaffBenefit[];
}) {
  const [selectedPlan, setSelectedPlan] = useState<StaffBenefitPlan | null>(null);
  const [selectedPerk, setSelectedPerk] = useState<StaffBenefit | null>(null);
  const [category, setCategory] = useState(ALL);
  const [query, setQuery] = useState("");

  const categories = useMemo(
    () => [ALL, ...Array.from(new Set(perks.map((perk) => perk.category)))],
    [perks],
  );

  const visiblePerks = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return perks.filter((perk) => {
      if (category !== ALL && perk.category !== category) return false;
      if (!needle) return true;
      return [perk.title, perk.description, perk.discountText, perk.category, perk.promoCode]
        .join(" ")
        .toLowerCase()
        .includes(needle);
    });
  }, [perks, category, query]);

  const dependentsCovered = plans.reduce((sum, plan) => sum + plan.dependentsCount, 0);

  return (
    <DetailPage subtitle="Your active company coverage and staff perks." title="Benefits">
      <div className="tl-rail">
        <DetailCard title="My benefits">
          {plans.length === 0 ? (
            <p className="lr-note">You are not enrolled in any benefit plans yet. HR will let you know when you are.</p>
          ) : null}
          {plans.map((plan) => (
            <div className="lr-row" key={plan.enrollmentId}>
              <div className="lr-main">
                <b>{plan.name}</b>
                <small>
                  {plan.provider || "Company plan"} · Limit {formatRinggit(plan.annualLimit)}
                  {plan.memberNumber ? ` · Member ${plan.memberNumber}` : ""}
                </small>
              </div>
              <span className="lr-chip" data-status="Complete">
                {plan.category}
              </span>
              <button className="tl-outline" onClick={() => setSelectedPlan(plan)} type="button">
                Details
              </button>
            </div>
          ))}
        </DetailCard>

        <DetailCard title="Company perks">
          <div className="field-inline" style={{ marginBottom: "0.75rem" }}>
            <WorkplaceSearch label="Search perks" query={query} change={setQuery} />
          </div>
          <div className="field-inline" style={{ marginBottom: "0.75rem" }}>
            {categories.map((item) => (
              <button
                className={category === item ? "tl-primary" : "tl-outline"}
                key={item}
                onClick={() => setCategory(item)}
                type="button"
              >
                {item}
              </button>
            ))}
          </div>
          {perks.length === 0 ? <p className="lr-note">No company perks right now.</p> : null}
          {perks.length > 0 && visiblePerks.length === 0 ? (
            <p className="lr-note">No perks match your search.</p>
          ) : null}
          {visiblePerks.map((perk) => (
            <div className="lr-row" key={perk.id}>
              <div className="lr-main">
                <b>{perk.title}</b>
                <small>
                  {perk.category}
                  {perk.discountText ? ` · ${perk.discountText}` : ""}
                  {perk.promoCode ? ` · Code: ${perk.promoCode}` : ""}
                </small>
              </div>
              <button className="tl-outline" onClick={() => setSelectedPerk(perk)} type="button">
                View offer
              </button>
            </div>
          ))}
        </DetailCard>
      </div>

      <div className="tl-rail">
        <DetailCard highlight title="Coverage summary">
          <div className="lr-counts">
            <div>
              <strong>{plans.length}</strong>Active plans
            </div>
            <div>
              <strong>{dependentsCovered}</strong>Dependents covered
            </div>
          </div>
        </DetailCard>
      </div>

      {selectedPlan ? (
        <TimeDialog close={() => setSelectedPlan(null)} title={selectedPlan.name}>
          <div className="lr-reader">
            <div className="fm-answers">
              <div><dt>Provider</dt><dd>{selectedPlan.provider || "Not set"}</dd></div>
              <div><dt>Policy number</dt><dd>{selectedPlan.policyNumber || "Not set"}</dd></div>
              <div><dt>Member number</dt><dd>{selectedPlan.memberNumber || "Not set"}</dd></div>
              <div><dt>Annual limit</dt><dd>{formatRinggit(selectedPlan.annualLimit)}</dd></div>
              <div><dt>Employer contribution</dt><dd>{formatRinggit(selectedPlan.employerMonthly)} / month</dd></div>
              <div><dt>Your contribution</dt><dd>{formatRinggit(selectedPlan.employeeMonthly)} / month</dd></div>
              <div><dt>Dependents</dt><dd>{selectedPlan.dependentsCount}</dd></div>
              <div><dt>Coverage since</dt><dd>{formatBenefitDate(selectedPlan.effectiveDate)}</dd></div>
            </div>
            {selectedPlan.coverageSummary ? (
              <p className="lr-note">{selectedPlan.coverageSummary}</p>
            ) : null}
            <div className="tl-actions">
              <button className="tl-outline" onClick={() => setSelectedPlan(null)} type="button">
                Close
              </button>
            </div>
          </div>
        </TimeDialog>
      ) : null}

      {selectedPerk ? (
        <TimeDialog close={() => setSelectedPerk(null)} title={selectedPerk.title}>
          <div className="lr-reader">
            {selectedPerk.discountText ? (
              <p className="lr-note">
                <strong>{selectedPerk.discountText}</strong>
                {selectedPerk.promoCode ? ` · Code: ${selectedPerk.promoCode}` : ""}
              </p>
            ) : null}
            {selectedPerk.description ? <p className="lr-note">{selectedPerk.description}</p> : null}
            <div className="tl-actions">
              {selectedPerk.url ? (
                <a className="tl-primary" href={selectedPerk.url} rel="noopener noreferrer" target="_blank">
                  Open offer
                </a>
              ) : null}
              <button className="tl-outline" onClick={() => setSelectedPerk(null)} type="button">
                Close
              </button>
            </div>
          </div>
        </TimeDialog>
      ) : null}
    </DetailPage>
  );
}
