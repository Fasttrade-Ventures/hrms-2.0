import { isPublicJob, toPublicJob, type PublicJob } from "@hrms/domain";
import type { PublicJobApplicationInput } from "@hrms/validation";

import { createAdminClient } from "@/lib/supabase/admin";

import { moneyOrNull } from "./public-salary";

export type PublicCareerBoard = {
  organizationName: string;
  orgSlug: string;
  jobs: PublicJob[];
};

type PublicRequisitionRow = {
  id: string;
  title: string;
  description: string | null;
  employment_type: string | null;
  status: string;
  published: boolean | null;
  salary_min: number | string | null;
  salary_max: number | string | null;
};

export async function loadPublicCareerBoard(orgSlug: string): Promise<PublicCareerBoard | null> {
  const slug = orgSlug.trim();
  if (!slug) return null;

  const admin = createAdminClient();
  const { data: org, error } = await admin
    .from("organizations")
    .select("id, name, slug, currency")
    .eq("slug", slug)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!org) return null;

  const { data: rows, error: jobsError } = await admin
    .from("job_requisitions")
    .select("id, title, description, employment_type, status, published, salary_min, salary_max")
    .eq("organization_id", org.id)
    .eq("published", true)
    .eq("status", "open")
    .order("created_at", { ascending: false });

  if (jobsError) throw new Error(jobsError.message);

  const jobs = ((rows ?? []) as PublicRequisitionRow[])
    .map((row) =>
      toPublicJob({
        id: row.id,
        title: row.title,
        description: row.description,
        employmentType: row.employment_type,
        status: row.status,
        published: row.published === true,
        salaryMin: moneyOrNull(row.salary_min),
        salaryMax: moneyOrNull(row.salary_max),
        currency: org.currency,
      }),
    )
    .filter((job): job is PublicJob => job !== null);

  return {
    organizationName: org.name,
    orgSlug: org.slug,
    jobs,
  };
}

export async function submitPublicApplication(input: PublicJobApplicationInput): Promise<void> {
  const admin = createAdminClient();
  const { data: org, error: orgError } = await admin
    .from("organizations")
    .select("id")
    .eq("slug", input.orgSlug)
    .maybeSingle();

  if (orgError) throw new Error("We could not submit your application. Try again.");
  if (!org) throw new Error("This careers page is not available.");

  const { data: requisition, error: requisitionError } = await admin
    .from("job_requisitions")
    .select("id, status, published")
    .eq("id", input.requisitionId)
    .eq("organization_id", org.id)
    .maybeSingle();

  if (requisitionError) throw new Error("We could not submit your application. Try again.");
  if (
    !requisition ||
    !isPublicJob({ status: requisition.status, published: requisition.published === true })
  ) {
    throw new Error("This role is not open for applications.");
  }

  const email = input.email.trim().toLowerCase();
  const { data: existingRows, error: existingError } = await admin
    .from("job_candidates")
    .select("id, source")
    .eq("organization_id", org.id)
    .eq("email", email)
    .limit(1);

  if (existingError) throw new Error("We could not submit your application. Try again.");

  const existing = existingRows?.[0];
  let candidateId = existing?.id;

  if (!candidateId) {
    const { data: candidate, error } = await admin
      .from("job_candidates")
      .insert({
        organization_id: org.id,
        full_name: input.fullName.trim(),
        email,
        phone: input.phone,
        source: "careers",
      })
      .select("id")
      .single();

    if (error || !candidate) throw new Error("We could not submit your application. Try again.");
    candidateId = candidate.id;
  } else if (!existing?.source?.trim()) {
    await admin
      .from("job_candidates")
      .update({ source: "careers" })
      .eq("id", candidateId)
      .eq("organization_id", org.id);
  }

  const { data: existingApplications, error: applicationLookupError } = await admin
    .from("job_applications")
    .select("id")
    .eq("organization_id", org.id)
    .eq("requisition_id", requisition.id)
    .eq("candidate_id", candidateId)
    .limit(1);

  if (applicationLookupError) throw new Error("We could not submit your application. Try again.");
  if (existingApplications && existingApplications.length > 0) {
    throw new Error("You have already applied for this role.");
  }

  const now = new Date().toISOString();
  const { error: applicationError } = await admin.from("job_applications").insert({
    organization_id: org.id,
    requisition_id: requisition.id,
    candidate_id: candidateId,
    stage: "applied",
    applied_at: now,
    stage_updated_at: now,
  });

  if (applicationError) {
    if (applicationError.code === "23505") {
      throw new Error("You have already applied for this role.");
    }
    throw new Error("We could not submit your application. Try again.");
  }
}

export type PublicJobDetail = {
  organizationName: string;
  orgSlug: string;
  job: PublicJob;
  createdAt: string;
  branchName: string | null;
  timeZone: string | null;
};

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** One open, published role for its own page. Anything else returns null. */
export async function loadPublicJob(
  orgSlug: string,
  requisitionId: string,
): Promise<PublicJobDetail | null> {
  const slug = orgSlug.trim();
  if (!slug || !UUID_PATTERN.test(requisitionId)) return null;

  const admin = createAdminClient();
  const { data: org, error } = await admin
    .from("organizations")
    .select("id, name, slug, currency, timezone")
    .eq("slug", slug)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!org) return null;

  const { data: row, error: jobError } = await admin
    .from("job_requisitions")
    .select(
      "id, title, description, employment_type, status, published, salary_min, salary_max, created_at, branches(name)",
    )
    .eq("id", requisitionId)
    .eq("organization_id", org.id)
    .eq("published", true)
    .eq("status", "open")
    .maybeSingle();
  if (jobError) throw new Error(jobError.message);
  if (!row) return null;

  const job = toPublicJob({
    id: row.id,
    title: row.title,
    description: row.description,
    employmentType: row.employment_type,
    status: row.status,
    published: row.published === true,
    salaryMin: moneyOrNull(row.salary_min),
    salaryMax: moneyOrNull(row.salary_max),
    currency: org.currency,
  });
  if (!job) return null;

  const branch = row.branches as unknown as { name: string } | null;

  return {
    organizationName: org.name,
    orgSlug: org.slug,
    job,
    createdAt: row.created_at,
    branchName: branch?.name ?? null,
    timeZone: (org.timezone as string | null) ?? null,
  };
}
