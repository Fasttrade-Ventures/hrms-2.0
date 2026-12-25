-- One regular pay run per period. Adjustment runs for a period that already has a regular run
-- are allowed; the app pays only the difference for Australian companies and keeps Malaysian
-- companies to one run per period.

drop index if exists public.payroll_payruns_period_unique;

create unique index payroll_payruns_period_unique
  on public.payroll_payruns (
    organization_id,
    coalesce(pay_group_id, '00000000-0000-0000-0000-000000000000'::uuid),
    period_year,
    period_month,
    coalesce(period_week, 0)
  )
  where payrun_type = 'regular';
