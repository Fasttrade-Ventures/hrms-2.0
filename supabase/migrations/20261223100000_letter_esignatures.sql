-- Electronic signatures for HR letters.
-- HR sends a general letter to one employee; the employee signs it in the portal or
-- from an emailed link. The signed PDF is stored in the employee's documents.

-- Letter templates: a general type for HR letters (warnings, confirmations, etc.)
-- and a per-template switch that allows the letter to be sent for e-signature.
alter table public.hr_letter_templates
  drop constraint if exists hr_letter_templates_type_check;
alter table public.hr_letter_templates
  add constraint hr_letter_templates_type_check
    check (type in ('offer', 'employment_agreement', 'general'));
alter table public.hr_letter_templates
  add column if not exists requires_signature boolean not null default false;

create table if not exists public.hr_letter_signature_requests (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  employee_id uuid not null references public.employees(id) on delete cascade,
  template_id uuid references public.hr_letter_templates(id) on delete set null,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  -- Snapshot at send time so later template edits do not change what was signed.
  content_html text not null check (char_length(content_html) <= 50000),
  merge_values jsonb not null default '{}'::jsonb,
  details text not null default '' check (char_length(details) <= 2000),
  status text not null default 'sent'
    check (status in ('sent', 'viewed', 'signed', 'withdrawn', 'expired')),
  document_file_id uuid references public.file_objects(id) on delete set null,
  document_sha256 text not null check (document_sha256 ~ '^[0-9a-f]{64}$'),
  token_hash text,
  requested_by uuid references auth.users(id) on delete set null,
  sent_at timestamptz not null default now(),
  expires_at timestamptz not null,
  viewed_at timestamptz,
  reminder_sent_at timestamptz,
  signed_at timestamptz,
  signer_name text check (signer_name is null or char_length(btrim(signer_name)) between 1 and 120),
  signature_file_id uuid references public.file_objects(id) on delete set null,
  signature_sha256 text,
  signed_document_file_id uuid references public.file_objects(id) on delete set null,
  signed_document_sha256 text,
  employee_document_id uuid references public.employee_documents(id) on delete set null,
  withdrawn_at timestamptz,
  expired_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint hr_letter_signature_signed_fields check (
    status <> 'signed'
      or (
        signed_at is not null
        and signer_name is not null
        and signed_document_file_id is not null
        and signed_document_sha256 is not null
      )
  ),
  constraint hr_letter_signature_token_open check (
    token_hash is null or status in ('sent', 'viewed')
  )
);

create index if not exists idx_hr_letter_signature_org_status
  on public.hr_letter_signature_requests (organization_id, status, sent_at desc);
create index if not exists idx_hr_letter_signature_employee
  on public.hr_letter_signature_requests (employee_id, status);
create index if not exists idx_hr_letter_signature_open_due
  on public.hr_letter_signature_requests (status, sent_at)
  where status in ('sent', 'viewed');
create unique index if not exists idx_hr_letter_signature_token
  on public.hr_letter_signature_requests (token_hash)
  where token_hash is not null;

-- Access: every read and write goes through the server with the service role.
alter table public.hr_letter_signature_requests enable row level security;
revoke all on public.hr_letter_signature_requests from public, anon, authenticated;
grant all on public.hr_letter_signature_requests to service_role;
