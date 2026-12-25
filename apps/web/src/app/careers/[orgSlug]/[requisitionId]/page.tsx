import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { CareersRole } from "@/components/careers/careers-role";
import {
  buildJobPostingJsonLd,
  calendarDate,
  jsonLdScript,
  plainDescription,
  publicCareerUrl,
} from "@/lib/recruitment/job-posting";
import { loadPublicJob } from "@/lib/recruitment/public-jobs";

export const dynamic = "force-dynamic";

type Params = Promise<{ orgSlug: string; requisitionId: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { orgSlug, requisitionId } = await params;
  const detail = await loadPublicJob(orgSlug, requisitionId);
  if (!detail) return { title: "Role not found · Hirix HR" };

  return {
    title: `${detail.job.title} · ${detail.organizationName} careers`,
    description: plainDescription(detail.job.description),
    alternates: { canonical: publicCareerUrl(detail.orgSlug, detail.job.id) },
  };
}

export default async function Page({ params }: { params: Params }) {
  const { orgSlug, requisitionId } = await params;
  const detail = await loadPublicJob(orgSlug, requisitionId);
  if (!detail) notFound();

  const jsonLd = buildJobPostingJsonLd({
    job: detail.job,
    organizationName: detail.organizationName,
    url: publicCareerUrl(detail.orgSlug, detail.job.id),
    datePosted: calendarDate(detail.createdAt, detail.job.currency, detail.timeZone),
    branchName: detail.branchName,
  });

  return (
    <>
      <script
        dangerouslySetInnerHTML={{ __html: jsonLdScript(jsonLd) }}
        type="application/ld+json"
      />
      <CareersRole
        job={detail.job}
        organizationName={detail.organizationName}
        orgSlug={detail.orgSlug}
      />
    </>
  );
}
