-- Hours and rates on pay lines, so an Australian payslip can show them.
alter table public.payroll_item_components
  add column if not exists hours numeric(8,2),
  add column if not exists rate numeric(12,4);

alter table public.employee_profiles
  add column if not exists ordinary_hours_per_week numeric(5,2),
  add column if not exists is_shiftworker boolean not null default false,
  add column if not exists award_allowance_codes text[] not null default '{}',
  add column if not exists deduction_consent_at timestamptz;

-- Parental leave and state long service leave sit beside the NES catalog.
-- Long service leave entitlement stays 0 until HR sets the state amount.
insert into public.leave_types (organization_id, name, entitlement_days, requires_attachment, is_unpaid, code)
select o.id, 'Parental leave', 0, true, true, 'nes_parental'
from public.organizations o
where o.country = 'AU'
  and not exists (
    select 1 from public.leave_types t
    where t.organization_id = o.id and t.code = 'nes_parental'
  );

insert into public.leave_types (organization_id, name, entitlement_days, requires_attachment, is_unpaid, code)
select o.id, 'Long service leave', 0, false, false, 'lsl'
from public.organizations o
where o.country = 'AU'
  and not exists (
    select 1 from public.leave_types t
    where t.organization_id = o.id and t.code = 'lsl'
  );
