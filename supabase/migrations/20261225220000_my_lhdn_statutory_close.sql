-- LHDN closeness, domestic-worker EIS, and PCB special schemes.
alter table public.employee_profiles
  add column if not exists is_domestic_worker boolean not null default false;

alter table public.employee_tax_profiles
  add column if not exists pcb_special_scheme text
    check (pcb_special_scheme is null or pcb_special_scheme in ('rep', 'knowledge_worker', 'c_suite'));

comment on column public.employee_profiles.is_domestic_worker is
  'Domestic servants are excluded from EIS under the Employment Insurance System Act 2017.';
comment on column public.employee_tax_profiles.pcb_special_scheme is
  'LHDN 15% MTD schemes: returning expert, IRDA knowledge worker, or approved C-suite.';

update public.statutory_rule_versions
set payload = jsonb_build_object(
  'defaultEmployeeRate', 11,
  'defaultEmployerRate', 13,
  'parts', jsonb_build_object(
    'A', jsonb_build_object('low', jsonb_build_array(13, 11), 'high', jsonb_build_array(12, 11)),
    'C', jsonb_build_object('low', jsonb_build_array(6.5, 5.5), 'high', jsonb_build_array(6, 5.5)),
    'E', jsonb_build_object('low', jsonb_build_array(4, 0), 'high', jsonb_build_array(4, 0))
  )
)
where rule_set = 'epf_malaysia';

update public.statutory_rule_versions
set payload = jsonb_build_object(
  'taxYear', 2026,
  'method', 'computerised',
  'individualRelief', 9000,
  'table', jsonb_build_array(
    jsonb_build_array(5000, 0.01, -400, -800),
    jsonb_build_array(20000, 0.03, -250, -650),
    jsonb_build_array(35000, 0.06, 600, 600),
    jsonb_build_array(50000, 0.11, 1500, 1500),
    jsonb_build_array(70000, 0.19, 3700, 3700),
    jsonb_build_array(100000, 0.25, 9400, 9400),
    jsonb_build_array(400000, 0.26, 84400, 84400),
    jsonb_build_array(600000, 0.28, 136400, 136400),
    jsonb_build_array(2000000, 0.3, 528400, 528400)
  )
)
where rule_set = 'pcb_mtd_malaysia'
  and effective_from = '2026-01-01';

insert into public.statutory_rule_versions (rule_set, effective_from, source_url, payload)
select
  'pcb_mtd_malaysia',
  '2027-01-01',
  'https://www.hasil.gov.my/wp-content/uploads/Spesifikasi-Kaedah-Pengiraan-Berkomputer-PCB-2027.pdf',
  jsonb_build_object(
    'taxYear', 2027,
    'method', 'computerised',
    'individualRelief', 12000,
    'table', jsonb_build_array(
      jsonb_build_array(5000, 0.01, -400, -800),
      jsonb_build_array(20000, 0.03, -250, -650),
      jsonb_build_array(35000, 0.06, 600, 600),
      jsonb_build_array(50000, 0.11, 1500, 1500),
      jsonb_build_array(70000, 0.18, 3700, 3700),
      jsonb_build_array(100000, 0.24, 9100, 9100),
      jsonb_build_array(150000, 0.25, 21100, 21100),
      jsonb_build_array(400000, 0.26, 83600, 83600),
      jsonb_build_array(600000, 0.28, 135600, 135600),
      jsonb_build_array(1000000, 0.3, 247600, 247600)
    )
  )
where not exists (
  select 1 from public.statutory_rule_versions
  where rule_set = 'pcb_mtd_malaysia' and effective_from = '2027-01-01'
);

insert into public.required_documents (organization_id, name, description, requires_expiry, warning_days, is_active, sort_order)
select o.id, docs.name, docs.description, false, 30, true, docs.sort_order
from public.organizations o
cross join (
  values
    ('KWSP 17A (AHL)', 'Written election for a higher employee EPF rate.', 20),
    ('LINDUNG 24 Jam opt-out', 'Written LINDUNG 24 Jam opt-out for a Malaysian employee.', 21)
) as docs(name, description, sort_order)
where o.country = 'MY'
on conflict (organization_id, name) do nothing;
