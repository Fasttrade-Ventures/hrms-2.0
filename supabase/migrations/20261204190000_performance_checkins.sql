create table public.performance_checkins (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  employee_id uuid not null references public.employees(id) on delete cascade,
  author_employee_id uuid not null references public.employees(id) on delete cascade,
  body text not null,
  met_on date not null,
  created_at timestamptz not null default now(),
  constraint performance_checkins_body_len check (char_length(btrim(body)) between 1 and 2000)
);

alter table public.performance_checkins enable row level security;

create policy performance_checkins_org on public.performance_checkins for all
  using (organization_id in (select public.current_user_org_ids()))
  with check (organization_id in (select public.current_user_org_ids()));

create index performance_checkins_employee_met_on
  on public.performance_checkins (organization_id, employee_id, met_on desc);

grant all on table public.performance_checkins to authenticated, service_role, anon;
