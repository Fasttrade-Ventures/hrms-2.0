/** Pure helpers for public role pages and job-posting data. No I/O. */

import type { PublicJob } from "@hrms/domain";

const EMPLOYMENT_TYPES: Record<string, string> = {
  full_time: "FULL_TIME",
  part_time: "PART_TIME",
  contract: "CONTRACTOR",
  intern: "INTERN",
};

const COUNTRIES: Record<string, string> = {
  MYR: "MY",
  AUD: "AU",
};

export function siteUrl(): string {
  const value = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  return value.replace(/\/+$/, "");
}

/** Public role link. Without a requisition id it links to the careers list. */
export function publicCareerUrl(orgSlug: string, requisitionId?: string, base = siteUrl()): string {
  const careers = `${base}/careers/${encodeURIComponent(orgSlug)}`;
  return requisitionId ? `${careers}/${encodeURIComponent(requisitionId)}` : careers;
}

/** Keeps the JSON-LD safe to place inside a script tag. */
export function jsonLdScript(value: unknown): string {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

export function plainDescription(text: string, limit = 160): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > limit ? `${flat.slice(0, limit - 1).trimEnd()}…` : flat;
}

/**
 * schema.org JobPosting for a public role. Salary is left out because the
 * requisition does not record its pay period, and a wrong unit would mislead search.
 */
export function buildJobPostingJsonLd(input: {
  job: PublicJob;
  organizationName: string;
  url: string;
  /** Calendar date (YYYY-MM-DD) the role was created. Google needs a posting date. */
  datePosted: string;
  branchName: string | null;
}): Record<string, unknown> {
  const { job } = input;
  const employmentType = job.employmentType ? EMPLOYMENT_TYPES[job.employmentType] : undefined;
  const country = COUNTRIES[job.currency];

  return {
    "@context": "https://schema.org",
    "@type": "JobPosting",
    title: job.title,
    description: job.description,
    datePosted: input.datePosted,
    url: input.url,
    hiringOrganization: {
      "@type": "Organization",
      name: input.organizationName,
    },
    ...(employmentType ? { employmentType } : {}),
    ...(input.branchName && country
      ? {
          jobLocation: {
            "@type": "Place",
            address: {
              "@type": "PostalAddress",
              addressLocality: input.branchName,
              addressCountry: country,
            },
          },
        }
      : {}),
  };
}

/** The calendar date (YYYY-MM-DD) in the company's time zone, or the currency's default zone. */
export function calendarDate(iso: string, currency: string, timeZone?: string | null): string {
  const zone = timeZone || (currency === "AUD" ? "Australia/Sydney" : "Asia/Kuala_Lumpur");
  return new Intl.DateTimeFormat("en-CA", { timeZone: zone }).format(new Date(iso));
}
