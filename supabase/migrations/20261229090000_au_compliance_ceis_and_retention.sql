-- Casual Employment Information Statement is an Australian policy kind.
alter table public.policies drop constraint if exists policies_kind_check;
alter table public.policies
  add constraint policies_kind_check
  check (kind in ('policy', 'fair_work_information_statement', 'casual_employment_information_statement'));

create unique index if not exists policies_one_ceis_per_org
  on public.policies (organization_id)
  where kind = 'casual_employment_information_statement';

-- Australian payroll and leave records must be kept for 7 years (Fair Work Regulations).
update public.organizations
set document_retention_days = greatest(coalesce(document_retention_days, 2555), 2555)
where country = 'AU'
  and (document_retention_days is null or document_retention_days < 2555);
