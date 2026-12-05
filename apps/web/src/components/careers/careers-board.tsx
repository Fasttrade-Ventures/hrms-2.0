import type { PublicJob } from "@hrms/domain";

import { CareersApplyForm } from "@/components/careers/careers-apply-form";
import { OfferPublicShell } from "@/components/offer/offer-public-shell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatEmploymentType } from "@/lib/employees/display-labels";
import { formatJobSalaryRange } from "@/lib/recruitment/public-salary";

export function CareersBoard({
  organizationName,
  orgSlug,
  jobs,
}: {
  organizationName: string;
  orgSlug: string;
  jobs: PublicJob[];
}) {
  const feedHref = `/careers/${encodeURIComponent(orgSlug)}/feed.json`;

  return (
    <OfferPublicShell heading={`${organizationName} careers`}>
      <p className="text-sm text-muted-foreground">
        Open roles. Apply with your name, email, and phone.
      </p>
      {jobs.length === 0 ? (
        <Card className="py-0">
          <CardHeader className="px-5 py-5">
            <CardTitle>No open roles right now</CardTitle>
            <CardDescription>
              Check back later. Held and closed roles are not listed here.
            </CardDescription>
          </CardHeader>
        </Card>
      ) : (
        <div className="space-y-4">
          {jobs.map((job) => {
            const typeLabel = job.employmentType ? formatEmploymentType(job.employmentType) : null;
            const salaryLabel = formatJobSalaryRange(job.salaryMin, job.salaryMax, job.currency);
            const meta = [typeLabel, salaryLabel].filter(Boolean).join(" · ");
            return (
              <Card className="py-0" key={job.id}>
                <CardHeader className="px-5 pt-5">
                  <CardTitle>{job.title}</CardTitle>
                  {meta ? <CardDescription>{meta}</CardDescription> : null}
                </CardHeader>
                <CardContent className="space-y-4 px-5 pb-5">
                  {job.description ? (
                    <p className="whitespace-pre-wrap text-sm text-foreground">{job.description}</p>
                  ) : null}
                  <CareersApplyForm orgSlug={orgSlug} requisitionId={job.id} />
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
      <p className="text-sm">
        <a className="font-medium text-primary underline" href={feedHref}>
          Job feed (JSON)
        </a>
      </p>
    </OfferPublicShell>
  );
}
