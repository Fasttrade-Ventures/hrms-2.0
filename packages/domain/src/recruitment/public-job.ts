/** A requisition is public only when HR published it and it is still open. */

export type PublicJob = {
  id: string;
  title: string;
  description: string;
  employmentType: string | null;
  salaryMin: number | null;
  salaryMax: number | null;
  currency: "MYR" | "AUD";
};

export function isPublicJob(input: { status: string; published: boolean }): boolean {
  return input.published === true && input.status === "open";
}

function salaryOrNull(value: number | null): number | null {
  if (value === null) return null;
  return Number.isFinite(value) ? value : null;
}

export function toPublicJob(input: {
  id: string;
  title: string;
  description: string | null;
  employmentType: string | null;
  status: string;
  published: boolean;
  salaryMin: number | null;
  salaryMax: number | null;
  currency: string;
}): PublicJob | null {
  if (!isPublicJob(input)) return null;
  return {
    id: input.id,
    title: input.title,
    description: input.description ?? "",
    employmentType: input.employmentType,
    salaryMin: salaryOrNull(input.salaryMin),
    salaryMax: salaryOrNull(input.salaryMax),
    currency: input.currency === "AUD" ? "AUD" : "MYR",
  };
}
