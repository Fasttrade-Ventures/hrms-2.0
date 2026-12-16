alter table public.payroll_payrun_items
  add column if not exists payg_withholding numeric(14,2) not null default 0,
  add column if not exists super_guarantee numeric(14,2) not null default 0,
  add column if not exists ordinary_time_earnings numeric(14,2) not null default 0;

-- The checksum is a label for this single rate, not a hash of a tax table.
insert into public.statutory_rule_versions (rule_set, effective_from, source_url, checksum, payload)
values (
  'au_super_guarantee',
  '2025-07-01',
  'https://www.ato.gov.au/tax-rates-and-codes/key-superannuation-rates-and-thresholds/super-guarantee',
  'au-sg-rate-0.12-from-2025-07-01',
  '{"rate":0.12}'::jsonb
);

-- Include Australian totals in the pay-run summary aggregate.
drop function if exists public.payrun_item_totals(uuid, uuid);

create function public.payrun_item_totals(p_organization_id uuid, p_payrun_id uuid)
returns table (
  gross_pay numeric,
  epf_employee numeric,
  epf_employer numeric,
  socso_employee numeric,
  socso_employer numeric,
  eis_employee numeric,
  eis_employer numeric,
  pcb numeric,
  hrdf_employer numeric,
  net_pay numeric,
  flagged_count bigint,
  payg_withholding numeric,
  super_guarantee numeric,
  ordinary_time_earnings numeric
)
language sql
stable
security definer
set search_path = public
as $$
  select
    coalesce(sum(gross_pay), 0),
    coalesce(sum(epf_employee), 0),
    coalesce(sum(epf_employer), 0),
    coalesce(sum(socso_employee), 0),
    coalesce(sum(socso_employer), 0),
    coalesce(sum(eis_employee), 0),
    coalesce(sum(eis_employer), 0),
    coalesce(sum(pcb), 0),
    coalesce(sum(hrdf_employer), 0),
    coalesce(sum(net_pay), 0),
    count(*) filter (where requires_resolution),
    coalesce(sum(payg_withholding), 0),
    coalesce(sum(super_guarantee), 0),
    coalesce(sum(ordinary_time_earnings), 0)
  from public.payroll_payrun_items
  where organization_id = p_organization_id
    and payrun_id = p_payrun_id;
$$;

revoke all on function public.payrun_item_totals(uuid, uuid) from public;
grant execute on function public.payrun_item_totals(uuid, uuid) to authenticated, service_role;
