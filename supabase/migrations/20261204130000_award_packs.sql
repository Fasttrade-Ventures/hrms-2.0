-- Award packs a company loads from a Fair Work pay guide.
-- The engine does not embed pay-guide rates. Payload is the pack JSON.
-- organization_id is indexed because the RLS policy filters on it.

create table public.award_packs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  source_url text not null,
  effective_from date not null,
  checksum text not null,
  payload jsonb not null,
  created_at timestamptz not null default now(),
  unique (organization_id, checksum)
);

create index award_packs_organization_id_idx on public.award_packs (organization_id);

alter table public.employee_profiles
  add column if not exists award_pack_id uuid references public.award_packs(id) on delete set null,
  add column if not exists award_classification_code text;

create index employee_profiles_award_pack_id_idx on public.employee_profiles (award_pack_id);

alter table public.award_packs enable row level security;

create policy award_packs_org on public.award_packs for all
  using (organization_id in (select public.current_user_org_ids()))
  with check (organization_id in (select public.current_user_org_ids()));
