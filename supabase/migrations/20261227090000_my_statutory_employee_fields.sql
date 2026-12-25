-- Malaysian statutory data needed to pick EPF Third Schedule parts, EIS/SOCSO coverage,
-- PCB residency/category and LINDUNG 24 Jam membership. Additive only; no payrun rows change.

alter table public.employee_profiles
  add column if not exists citizenship text
    check (citizenship in ('citizen', 'pr', 'foreign')),
  add column if not exists tax_resident boolean not null default true,
  add column if not exists is_disabled boolean not null default false,
  add column if not exists lindung_opted_out boolean not null default false,
  add column if not exists socso_first_contribution_after_55 boolean not null default false;

comment on column public.employee_profiles.citizenship is
  'citizen / pr (permanent resident) / foreign. Null means unknown: payroll pre-check flags it.';
comment on column public.employee_profiles.tax_resident is
  'Malaysian tax resident (ITA 1967 s.7). Non-residents pay flat 30% MTD.';
comment on column public.employee_profiles.lindung_opted_out is
  'Malaysian employee opted out of LINDUNG 24 Jam on Portal Lindung Faedah. Foreign workers cannot opt out.';
comment on column public.employee_profiles.socso_first_contribution_after_55 is
  'No SOCSO/EIS contribution before age 55: SOCSO Second Category, and no EIS from age 57.';

alter table public.employee_tax_profiles
  add column if not exists spouse_disabled boolean not null default false;

alter table public.employee_dependents
  add column if not exists is_disabled boolean not null default false,
  add column if not exists in_higher_education boolean not null default false;

alter table public.employees
  add column if not exists last_working_date date;

comment on column public.employees.last_working_date is
  'Last day of service. Payroll prorates the final month by calendar days (Employment Act s.18A).';

-- Backfill where it can be inferred safely.
update public.employee_profiles
set citizenship = 'foreign'
where citizenship is null and is_foreign_worker = true;

update public.employee_profiles
set citizenship = 'citizen'
where citizenship is null
  and coalesce(is_foreign_worker, false) = false
  and regexp_replace(coalesce(ic_number, ''), '[^0-9]', '', 'g') ~ '^[0-9]{12}$';

-- Keep the legacy flag in step with citizenship.
create or replace function public.sync_employee_foreign_worker_flag()
returns trigger
language plpgsql
as $$
begin
  if new.citizenship is not null then
    new.is_foreign_worker := new.citizenship = 'foreign';
  end if;
  return new;
end;
$$;

drop trigger if exists employee_profiles_sync_foreign_worker on public.employee_profiles;
create trigger employee_profiles_sync_foreign_worker
before insert or update of citizenship on public.employee_profiles
for each row execute function public.sync_employee_foreign_worker_flag();

-- Statutory wage flags on seeded components (EPF Act s.2, SOCSO Act s.2, PSMB levy wages).
-- Overtime is not EPF or HRDF wages; annual bonus is not SOCSO/EIS or HRDF wages; travelling
-- allowances are not EPF/SOCSO/EIS or HRDF wages; meal allowance is taxable and EPF wages;
-- attendance allowance is not a fixed allowance, so it is excluded from HRDF levy wages.
update public.payroll_components set is_epf = false, is_hrdf = false
where is_system and code = 'OT_PAY';

update public.payroll_components set is_socso = false, is_eis = false, is_hrdf = false
where is_system and code = 'BONUS';

update public.payroll_components set is_epf = false, is_socso = false, is_eis = false, is_hrdf = false
where is_system and code in ('ALLOW_TRANSPORT', 'ALLOW_PETROL');

update public.payroll_components set is_epf = true, is_pcb = true
where is_system and code = 'ALLOW_MEAL';

update public.payroll_components set is_hrdf = false
where is_system and code = 'ALLOW_ATTEND';
