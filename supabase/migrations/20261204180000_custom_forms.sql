-- Company-defined forms. Submissions are approved through the existing
-- approval engine, which writes status and approval_request_id on the
-- source row after it creates the approval request.

create table public.form_definitions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now()
);

create table public.form_fields (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  form_id uuid not null references public.form_definitions(id) on delete cascade,
  key text not null,
  label text not null,
  field_type text not null check (field_type in ('text', 'number', 'date', 'boolean')),
  required boolean not null default false,
  sort_order integer not null default 0,
  unique (form_id, key)
);

create table public.form_submissions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  form_id uuid not null references public.form_definitions(id) on delete cascade,
  employee_id uuid not null references public.employees(id) on delete cascade,
  values jsonb not null,
  status public.approval_status not null default 'draft',
  approval_request_id uuid references public.approval_requests(id) on delete set null,
  created_at timestamptz not null default now()
);

create index idx_form_definitions_org on public.form_definitions (organization_id);
create index idx_form_fields_form on public.form_fields (form_id, sort_order);
create index idx_form_submissions_employee on public.form_submissions (organization_id, employee_id, created_at desc);

alter table public.form_definitions enable row level security;
alter table public.form_fields enable row level security;
alter table public.form_submissions enable row level security;

create policy form_definitions_org on public.form_definitions for all
  using (organization_id in (select public.current_user_org_ids()))
  with check (organization_id in (select public.current_user_org_ids()));
create policy form_fields_org on public.form_fields for all
  using (organization_id in (select public.current_user_org_ids()))
  with check (organization_id in (select public.current_user_org_ids()));
create policy form_submissions_org on public.form_submissions for all
  using (organization_id in (select public.current_user_org_ids()))
  with check (organization_id in (select public.current_user_org_ids()));

grant all on public.form_definitions to authenticated, service_role, anon;
grant all on public.form_fields to authenticated, service_role, anon;
grant all on public.form_submissions to authenticated, service_role, anon;
