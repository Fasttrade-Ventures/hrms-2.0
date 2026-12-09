-- NES leave codes for Australian organisations. Malaysian rows stay without a code.
-- Existing Medical Leave and Hospitalization Leave rows are left in place.

alter table public.leave_types
  add column if not exists code text;

create unique index if not exists leave_types_org_code_key
  on public.leave_types (organization_id, code)
  where code is not null;

insert into public.leave_types (organization_id, name, entitlement_days, requires_attachment, is_unpaid, code)
select o.id, v.name, v.entitlement_days, v.requires_attachment, v.is_unpaid, v.code
from public.organizations o
cross join (
  values
    ('Annual leave', 20::numeric, false, false, 'nes_annual'),
    ('Personal/carer''s leave', 10::numeric, false, false, 'nes_personal'),
    ('Compassionate leave', 2::numeric, false, false, 'nes_compassionate'),
    ('Family and domestic violence leave', 10::numeric, false, false, 'nes_fdv'),
    ('Unpaid leave', 0::numeric, false, true, 'unpaid')
) as v(name, entitlement_days, requires_attachment, is_unpaid, code)
where o.country = 'AU'
on conflict (organization_id, name) do update
  set code = excluded.code
  where public.leave_types.code is null;

-- The column default of 14 is the Malaysian seed. Treat an Australian employee
-- still on that default as unset. A company that had saved 14 on purpose sets it again.
update public.employees e
set annual_leave_entitlement = 20
from public.organizations o
where e.organization_id = o.id
  and o.country = 'AU'
  and e.annual_leave_entitlement = 14;
