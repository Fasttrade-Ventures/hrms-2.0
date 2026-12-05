-- Drawn offer signatures and signed policy acknowledgements.
-- One Fair Work Information Statement row per organisation.

alter table public.job_offers
  add column if not exists signer_name text,
  add column if not exists signed_at timestamptz,
  add column if not exists signature_sha256 text;

alter table public.policies
  add column if not exists requires_signature boolean not null default false,
  add column if not exists kind text not null default 'policy';

alter table public.policies drop constraint if exists policies_kind_check;
alter table public.policies
  add constraint policies_kind_check
  check (kind in ('policy', 'fair_work_information_statement'));

create unique index if not exists policies_one_fwis_per_org
  on public.policies (organization_id)
  where kind = 'fair_work_information_statement';

alter table public.policy_acknowledgements
  add column if not exists signature_file_id uuid references public.file_objects(id) on delete set null,
  add column if not exists signature_sha256 text,
  add column if not exists signer_name text;
