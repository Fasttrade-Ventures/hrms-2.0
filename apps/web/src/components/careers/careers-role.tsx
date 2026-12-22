import Link from "next/link";

import type { PublicJob } from "@hrms/domain";

import { CareersApplyForm } from "@/components/careers/careers-apply-form";
import { CopyLinkButton } from "@/components/careers/copy-link-button";
import { OfferPublicShell } from "@/components/offer/offer-public-shell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatEmploymentType } from "@/lib/employees/display-labels";
import { formatJobSalaryRange } from "@/lib/recruitment/public-salary";

export function CareersRole({
  job,
  organizationName,
  orgSlug,
}: {
  job: PublicJob;
  organizationName: string;
  orgSlug: string;
}) {
  const meta = [
    organizationName,
    job.employmentType ? formatEmploymentType(job.employmentType) : null,
    formatJobSalaryRange(job.salaryMin, job.salaryMax, job.currency),
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <OfferPublicShell heading={job.title}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          className="text-sm font-medium text-primary underline"
          href={`/careers/${encodeURIComponent(orgSlug)}`}
        >
          ← All roles
        </Link>
        <CopyLinkButton />
      </div>
      <Card className="py-0">
        <CardHeader className="px-5 pt-5">
          <CardDescription>{meta}</CardDescription>
        </CardHeader>
        <CardContent className="px-5 pb-5">
          <p className="whitespace-pre-wrap text-sm text-foreground">{job.description}</p>
        </CardContent>
      </Card>
      <Card className="py-0">
        <CardHeader className="px-5 pt-5">
          <CardTitle>Apply for this role</CardTitle>
        </CardHeader>
        <CardContent className="px-5 pb-5">
          <CareersApplyForm orgSlug={orgSlug} requisitionId={job.id} />
        </CardContent>
      </Card>
    </OfferPublicShell>
  );
}
