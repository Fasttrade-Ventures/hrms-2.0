-- Public careers page. A role is listed only when published is true and status is open.

alter table public.job_requisitions
  add column if not exists published boolean not null default false,
  add column if not exists salary_min numeric(12,2),
  add column if not exists salary_max numeric(12,2);

alter table public.job_requisitions
  drop constraint if exists job_requisitions_salary_min_check;

alter table public.job_requisitions
  add constraint job_requisitions_salary_min_check
  check (salary_min is null or salary_min >= 0);

alter table public.job_requisitions
  drop constraint if exists job_requisitions_salary_max_check;

alter table public.job_requisitions
  add constraint job_requisitions_salary_max_check
  check (salary_max is null or salary_max >= 0);

alter table public.job_requisitions
  drop constraint if exists job_requisitions_salary_range_check;

alter table public.job_requisitions
  add constraint job_requisitions_salary_range_check
  check (salary_min is null or salary_max is null or salary_max >= salary_min);

create index if not exists job_requisitions_public_idx
  on public.job_requisitions (organization_id)
  where published = true and status = 'open';
