-- Plan prices from the marketing site (RM 39 / 99 / 179 a month, before SST).
-- Existing subscriptions keep the prices they signed up at (snapshot below),
-- and organisations that already exist keep the features they use today.

-- 1. Each subscription stores its own prices.
alter table public.organization_billing_subscriptions
  add column if not exists price_base_monthly_sen integer,
  add column if not exists price_base_yearly_sen integer,
  add column if not exists price_overage_sen integer;

update public.organization_billing_subscriptions s
set
  price_base_monthly_sen = p.base_amount_sen_monthly,
  price_base_yearly_sen = p.base_amount_sen_yearly,
  price_overage_sen = p.overage_amount_sen
from public.billing_plans p
where p.id = s.plan_id
  and s.price_base_monthly_sen is null;

alter table public.organization_billing_subscriptions
  alter column price_base_monthly_sen set not null,
  alter column price_base_yearly_sen set not null,
  alter column price_overage_sen set not null,
  add constraint organization_billing_subscriptions_price_check check (
    price_base_monthly_sen > 0 and price_base_yearly_sen > 0 and price_overage_sen >= 0
  );

-- 2. New sign-ups get the new plan prices.
update public.billing_plans
set base_amount_sen_monthly = 3900, base_amount_sen_yearly = 39000, overage_amount_sen = 300
where tier = 'core';

update public.billing_plans
set base_amount_sen_monthly = 9900, base_amount_sen_yearly = 99000, overage_amount_sen = 600
where tier = 'professional';

update public.billing_plans
set base_amount_sen_monthly = 17900, base_amount_sen_yearly = 179000, overage_amount_sen = 1000
where tier = 'enterprise';

-- 3. Existing organisations keep Learning, Forms and multi-level approvals.
alter table public.organizations
  add column if not exists legacy_modules text[] not null default '{}';

update public.organizations
set legacy_modules = array['learning', 'forms', 'multi_level_approvals'];

alter table public.organizations
  add constraint organizations_legacy_modules_check check (
    legacy_modules <@ array['learning', 'forms', 'multi_level_approvals']::text[]
  );
