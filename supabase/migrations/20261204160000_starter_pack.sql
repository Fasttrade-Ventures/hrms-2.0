-- Pre-day-one Australian tax, super, and bank details, collected with a starter offer token.

alter table public.job_offer_tokens drop constraint if exists job_offer_tokens_purpose_check;
alter table public.job_offer_tokens
  add constraint job_offer_tokens_purpose_check
  check (purpose in ('respond', 'sign', 'starter'));

create table public.job_offer_starter_packs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  offer_id uuid not null unique references public.job_offers(id) on delete cascade,
  employment_basis text not null check (employment_basis in ('full_time', 'part_time', 'casual')),
  tax_number text not null,
  tax_free_threshold boolean not null,
  study_loan boolean not null,
  bsb text not null,
  bank_account_number text not null,
  super_fund_name text not null,
  super_usi text not null,
  super_member_number text not null,
  submitted_at timestamptz not null default now()
);

alter table public.job_offer_starter_packs enable row level security;

create policy job_offer_starter_packs_org on public.job_offer_starter_packs for all
  using (organization_id in (select public.current_user_org_ids()))
  with check (organization_id in (select public.current_user_org_ids()));
