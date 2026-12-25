import { ClaimSubmissionForm } from "@/components/employee/claim-submission-form";
import { ClaimHistory, ClaimSummary } from "@/components/employee/claim-history";
import { orgLocalDateString } from "@/lib/datetime/org-timezone";
import { getOrganizationTimezone } from "@/lib/hr/organization";
import { listClaimTypes } from "@/lib/employee/catalog";
import { listClaims } from "@/lib/employee/requests";
import { requireModule } from "@/lib/entitlements";
import { getOrganizationDisplay } from "@/lib/organization-display";

export default async function Page() {
  await requireModule("claims");
  const [claimTypes, claims, { currency }, zone] = await Promise.all([
    listClaimTypes(),
    listClaims(),
    getOrganizationDisplay(),
    getOrganizationTimezone(),
  ]);
  const today = orgLocalDateString(new Date(), zone);
  const month = today.slice(0, 7);
  let approved = 0;
  let pending = 0;
  for (const claim of claims) {
    if (!orgLocalDateString(new Date(claim.createdAt), zone).startsWith(month)) continue;
    if (claim.status === "approved") approved += Math.round(claim.amount * 100);
    if (claim.status === "pending") pending += Math.round(claim.amount * 100);
  }
  return (
    <div className="time-leave">
      <div className="tl-intro">
        <div><h1>Claims</h1><p>Submit expenses and mileage for approval.</p></div>
        <a className="tl-outline" href="#claim-history">
          <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 4v6h6M3.5 10a9 9 0 1 1 .7 6M12 7v5l3 2" />
          </svg>
          Claim history
        </a>
      </div>
      <ClaimSubmissionForm claimTypes={claimTypes} currency={currency} today={today}>
        <ClaimSummary today={today} currency={currency} approved={approved / 100} pending={pending / 100} />
      </ClaimSubmissionForm>
      <ClaimHistory claims={claims} currency={currency} />
    </div>
  );
}
