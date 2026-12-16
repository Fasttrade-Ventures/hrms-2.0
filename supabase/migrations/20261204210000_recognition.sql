create table public.recognitions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  from_employee_id uuid not null references public.employees(id) on delete cascade,
  to_employee_id uuid not null references public.employees(id) on delete cascade,
  kind text not null check (kind in ('peer', 'manager')),
  body text not null,
  created_at timestamptz not null default now(),
  check (from_employee_id <> to_employee_id),
  check (char_length(btrim(body)) between 1 and 500)
);

alter table public.recognitions enable row level security;

create policy recognitions_org on public.recognitions for all
  using (organization_id in (select public.current_user_org_ids()))
  with check (organization_id in (select public.current_user_org_ids()));

-- The length check matches recognitionPost so a direct insert cannot skip the 500-character limit.
-- The grant matches later migrations. The index serves the employee home list.
grant all on table public.recognitions to authenticated, service_role;

create index recognitions_recipient_created_idx
  on public.recognitions (organization_id, to_employee_id, created_at desc);
