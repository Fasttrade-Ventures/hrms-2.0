-- Remaining Malaysian payroll fields: SSW number, benefits in kind, and a 6-year wage-record floor.
alter table public.employee_profiles
  add column if not exists ssw_number text;

alter table public.employee_tax_profiles
  add column if not exists bik_amount numeric(12,2) not null default 0,
  add column if not exists living_accommodation numeric(12,2) not null default 0,
  add column if not exists esos_benefit numeric(12,2) not null default 0,
  add column if not exists tax_borne_by_employer numeric(12,2) not null default 0;

update public.organizations
set document_retention_days = greatest(coalesce(document_retention_days, 2190), 2190)
where country = 'MY'
  and (document_retention_days is null or document_retention_days < 2190);
