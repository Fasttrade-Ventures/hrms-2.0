create table public.employee_benefits (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  title text not null,
  description text not null default '',
  discount_text text not null default '',
  url text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create index employee_benefits_organization_id_idx on public.employee_benefits (organization_id);

alter table public.employee_benefits enable row level security;

create policy employee_benefits_org on public.employee_benefits for all
  using (organization_id in (select public.current_user_org_ids()))
  with check (organization_id in (select public.current_user_org_ids()));

grant all on table public.employee_benefits to authenticated, service_role, anon;
