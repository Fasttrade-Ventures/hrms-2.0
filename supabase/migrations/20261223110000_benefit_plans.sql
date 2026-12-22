-- Employee benefits: company perks gain a category, promo code and update time.
-- Structured benefit plans (medical, dental, optical, insurance, allowance) and the
-- HR-assigned enrollments of employees into them are new.

-- Access: every read and write goes through the server with the service role.
drop policy if exists employee_benefits_org on public.employee_benefits;
revoke all on public.employee_benefits from public, anon, authenticated;
grant all on public.employee_benefits to service_role;

alter table public.employee_benefits
  add column if not exists category text not null default 'Other'
    check (category in ('Fitness', 'Food & Drink', 'Health', 'Learning', 'Travel', 'Shopping', 'Other')),
  add column if not exists promo_code text not null default '' check (char_length(promo_code) <= 40),
  add column if not exists updated_at timestamptz not null default now();

alter table public.employee_benefits
  drop constraint if exists employee_benefits_title_length;
alter table public.employee_benefits
  add constraint employee_benefits_title_length check (char_length(btrim(title)) between 1 and 120);

create table if not exists public.benefit_plans (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  category text not null check (category in ('Medical', 'Dental', 'Optical', 'Insurance', 'Allowance', 'Other')),
  provider text not null default '' check (char_length(provider) <= 120),
  policy_number text not null default '' check (char_length(policy_number) <= 60),
  annual_limit numeric(12, 2) check (annual_limit is null or annual_limit >= 0),
  employer_monthly numeric(12, 2) check (employer_monthly is null or employer_monthly >= 0),
  employee_monthly numeric(12, 2) check (employee_monthly is null or employee_monthly >= 0),
  coverage_summary text not null default '' check (char_length(coverage_summary) <= 1000),
  active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_benefit_plans_org
  on public.benefit_plans (organization_id, active);

create table if not exists public.benefit_enrollments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  plan_id uuid not null references public.benefit_plans(id) on delete cascade,
  employee_id uuid not null references public.employees(id) on delete cascade,
  member_number text not null default '' check (char_length(member_number) <= 60),
  dependents_count integer not null default 0 check (dependents_count between 0 and 20),
  effective_date date not null,
  end_date date,
  notes text not null default '' check (char_length(notes) <= 500),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint benefit_enrollments_dates check (end_date is null or end_date >= effective_date)
);

-- One open enrollment per employee per plan. Ended enrollments are kept for history.
create unique index if not exists idx_benefit_enrollments_one_open
  on public.benefit_enrollments (plan_id, employee_id)
  where end_date is null;

create index if not exists idx_benefit_enrollments_employee
  on public.benefit_enrollments (organization_id, employee_id);

alter table public.benefit_plans enable row level security;
alter table public.benefit_enrollments enable row level security;
revoke all on public.benefit_plans, public.benefit_enrollments from public, anon, authenticated;
grant all on public.benefit_plans, public.benefit_enrollments to service_role;
