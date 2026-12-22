-- Custom forms v2: richer fields, record-only forms, department audiences,
-- attachments, employee withdrawal and server-only access.

-- Access: every read and write goes through the server with the service role.
drop policy if exists form_definitions_org on public.form_definitions;
drop policy if exists form_fields_org on public.form_fields;
drop policy if exists form_submissions_org on public.form_submissions;
revoke all on public.form_definitions, public.form_fields, public.form_submissions
  from public, anon, authenticated;
grant all on public.form_definitions, public.form_fields, public.form_submissions to service_role;

alter table public.form_definitions
  add column description text not null default '' check (char_length(description) <= 1000),
  add column status text not null default 'published' check (status in ('draft', 'published', 'closed')),
  add column approval_mode text not null default 'approval' check (approval_mode in ('approval', 'record')),
  add column department_ids uuid[] not null default '{}' check (cardinality(department_ids) <= 100),
  add column created_by uuid references auth.users(id) on delete set null,
  add column updated_at timestamptz not null default now(),
  add constraint form_definitions_name_length check (char_length(btrim(name)) between 1 and 120);
alter table public.form_definitions alter column status set default 'draft';

alter table public.form_fields drop constraint if exists form_fields_field_type_check;
alter table public.form_fields
  add constraint form_fields_field_type_check
    check (field_type in ('text', 'long', 'number', 'date', 'boolean', 'select', 'multi', 'file')),
  add column help text not null default '' check (char_length(help) <= 200),
  add column options text[] not null default '{}' check (cardinality(options) <= 20),
  add constraint form_fields_label_length check (char_length(btrim(label)) between 1 and 200),
  add constraint form_fields_choice_options check (
    field_type not in ('select', 'multi') or cardinality(options) between 2 and 20
  );

alter table public.form_submissions
  add column record_only boolean not null default false,
  add column updated_at timestamptz not null default now();

create index if not exists idx_form_submissions_form on public.form_submissions (form_id, created_at desc);
create index if not exists idx_form_submissions_approval on public.form_submissions (approval_request_id)
  where approval_request_id is not null;

create table public.form_submission_files (
  file_id uuid primary key references public.file_objects(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  submission_id uuid not null references public.form_submissions(id) on delete cascade,
  field_key text not null,
  created_at timestamptz not null default now()
);
create index idx_form_submission_files_submission on public.form_submission_files (submission_id);
alter table public.form_submission_files enable row level security;
revoke all on public.form_submission_files from public, anon, authenticated;
grant all on public.form_submission_files to service_role;

-- The approval engine only writes status back to the tables it knows; keep
-- form submissions in step with their approval request.
create or replace function public.form_submission_sync_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.form_submissions
  set status = new.status, updated_at = now()
  where id = (new.payload ->> 'sourceId')::uuid
    and organization_id = new.organization_id
    and approval_request_id = new.id
    and status is distinct from new.status;
  return new;
end;
$$;
revoke all on function public.form_submission_sync_status() from public, anon, authenticated;

create trigger approval_requests_form_status
  after update of status on public.approval_requests
  for each row
  when (
    new.status is distinct from old.status
    and new.payload ->> 'sourceTable' = 'form_submissions'
    and new.payload ->> 'sourceId' ~ '^[0-9a-fA-F-]{36}$'
  )
  execute function public.form_submission_sync_status();

-- Employees withdraw their own pending submission; the approval is cancelled with it.
create or replace function public.form_withdraw(p_org uuid, p_employee uuid, p_submission uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_request uuid;
  v_status public.approval_status;
begin
  select approval_request_id, status into v_request, v_status
  from public.form_submissions
  where id = p_submission and organization_id = p_org and employee_id = p_employee;
  if not found then raise exception 'Submission unavailable'; end if;
  if v_status <> 'pending' or v_request is null then raise exception 'Only pending requests can be withdrawn'; end if;

  perform 1 from public.approval_requests
  where id = v_request and organization_id = p_org
  for update;

  select status into v_status
  from public.form_submissions
  where id = p_submission
  for update;
  if v_status <> 'pending' then raise exception 'Only pending requests can be withdrawn'; end if;

  update public.approval_steps
  set status = 'cancelled', acted_at = now(), comment = 'Withdrawn by employee.'
  where approval_request_id = v_request and organization_id = p_org and status in ('pending', 'draft');

  update public.approval_requests
  set status = 'cancelled', resolved_at = now(), updated_at = now()
  where id = v_request and organization_id = p_org and status = 'pending';

  update public.form_submissions
  set status = 'cancelled', updated_at = now()
  where id = p_submission;
end;
$$;
revoke all on function public.form_withdraw(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.form_withdraw(uuid, uuid, uuid) to service_role;

-- Saves a form and its questions in one transaction. Questions that already
-- have answers keep their key and type and cannot be removed.
create or replace function public.form_save(p_org uuid, p_user uuid, p_form jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid := nullif(p_form ->> 'id', '')::uuid;
  v_answered boolean := false;
  v_field jsonb;
  v_field_id uuid;
  v_keep uuid[];
  v_order int := 0;
  v_type text;
begin
  if v_id is null then
    insert into public.form_definitions (organization_id, name, description, approval_mode, department_ids, status, created_by)
    values (p_org, btrim(p_form ->> 'name'), coalesce(p_form ->> 'description', ''), p_form ->> 'approvalMode',
            array(select jsonb_array_elements_text(p_form -> 'departmentIds'))::uuid[], 'draft', p_user)
    returning id into v_id;
  else
    perform 1 from public.form_definitions where id = v_id and organization_id = p_org for update;
    if not found then raise exception 'Form unavailable'; end if;
    v_answered := exists (select 1 from public.form_submissions where form_id = v_id);
    update public.form_definitions
    set name = btrim(p_form ->> 'name'),
        description = coalesce(p_form ->> 'description', ''),
        approval_mode = p_form ->> 'approvalMode',
        department_ids = array(select jsonb_array_elements_text(p_form -> 'departmentIds'))::uuid[],
        updated_at = now()
    where id = v_id;
  end if;

  v_keep := array(
    select (f ->> 'id')::uuid from jsonb_array_elements(p_form -> 'fields') f where nullif(f ->> 'id', '') is not null
  );
  if v_answered and exists (select 1 from public.form_fields where form_id = v_id and not (id = any (v_keep))) then
    raise exception 'Answered questions cannot be removed';
  end if;
  delete from public.form_fields where form_id = v_id and not (id = any (v_keep));

  for v_field in select * from jsonb_array_elements(p_form -> 'fields') loop
    v_order := v_order + 1;
    v_field_id := nullif(v_field ->> 'id', '')::uuid;
    if v_field_id is not null then
      select field_type into v_type from public.form_fields where id = v_field_id and form_id = v_id;
      if not found then raise exception 'Question unavailable'; end if;
      if v_answered and v_type <> v_field ->> 'fieldType' then
        raise exception 'Answered questions keep their type';
      end if;
      update public.form_fields
      set label = btrim(v_field ->> 'label'), field_type = v_field ->> 'fieldType',
          required = coalesce((v_field ->> 'required')::boolean, false),
          help = coalesce(v_field ->> 'help', ''),
          options = array(select jsonb_array_elements_text(coalesce(v_field -> 'options', '[]'))),
          sort_order = v_order
      where id = v_field_id;
    else
      insert into public.form_fields (organization_id, form_id, key, label, field_type, required, help, options, sort_order)
      values (p_org, v_id, v_field ->> 'key', btrim(v_field ->> 'label'), v_field ->> 'fieldType',
              coalesce((v_field ->> 'required')::boolean, false), coalesce(v_field ->> 'help', ''),
              array(select jsonb_array_elements_text(coalesce(v_field -> 'options', '[]'))), v_order);
    end if;
  end loop;
  return v_id;
end;
$$;
revoke all on function public.form_save(uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.form_save(uuid, uuid, jsonb) to service_role;
