-- Which state calendar a synced holiday came from, e.g. 'MY:Selangor:sat_sun' or 'AU:NSW'.
-- Null means HR added or edited the row, so the sync never renames or removes it.
alter table public.holidays
  add column if not exists sync_key text;

comment on column public.holidays.sync_key is
  'State calendar this row was synced from. Null when HR added or edited it.';

-- Dates HR removed from a branch. The holiday sync does not add them back.
create table if not exists public.holiday_sync_exclusions (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  holiday_date date not null,
  created_at timestamptz not null default now(),
  primary key (organization_id, branch_id, holiday_date)
);

alter table public.holiday_sync_exclusions enable row level security;

drop policy if exists holiday_sync_exclusions_hr on public.holiday_sync_exclusions;
create policy holiday_sync_exclusions_hr on public.holiday_sync_exclusions for all
  using (
    organization_id in (
      select m.organization_id
      from public.organization_memberships m
      where m.user_id = auth.uid() and 'hr_administrator' = any(m.roles)
    )
  );

grant all on public.holiday_sync_exclusions to authenticated, service_role;

-- A worker claims an email before sending it, so overlapping jobs do not send it twice.
alter table public.notification_outbox
  add column if not exists claimed_at timestamptz;

comment on column public.notification_outbox.claimed_at is
  'When a worker started sending this email. An old claim on a pending row can be taken over.';
