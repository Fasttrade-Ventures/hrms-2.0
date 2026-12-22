-- Employee self-service: staff ask HR to correct name, IC or other details.
-- Family (emergency contacts, dependents) edits by staff are direct and need no table here.

create table if not exists public.employee_profile_change_requests (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  employee_id uuid not null references public.employees(id) on delete cascade,
  request_type text not null check (request_type in ('full_name', 'ic_number', 'other')),
  current_value text not null default '' check (char_length(current_value) <= 300),
  requested_value text not null default '' check (char_length(requested_value) <= 300),
  note text not null default '' check (char_length(note) <= 1000),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'withdrawn')),
  review_note text not null default '' check (char_length(review_note) <= 1000),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint employee_profile_change_requests_review check (
    (status in ('pending', 'withdrawn') and reviewed_at is null)
    or (status in ('approved', 'rejected') and reviewed_at is not null)
  )
);

-- One open request per field. "Other" corrections can stack.
create unique index if not exists idx_profile_change_requests_one_open
  on public.employee_profile_change_requests (employee_id, request_type)
  where status = 'pending' and request_type <> 'other';

create index if not exists idx_profile_change_requests_queue
  on public.employee_profile_change_requests (organization_id, status, created_at);

alter table public.employee_profile_change_requests enable row level security;
revoke all on public.employee_profile_change_requests from public, anon, authenticated;
grant all on public.employee_profile_change_requests to service_role;
