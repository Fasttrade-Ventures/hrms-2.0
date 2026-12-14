-- Atomic concurrency-safe RPCs for approvals, request cancellations/revocations, and leave submission.
-- Ensures multi-table transitions and balance/overlap checks serialize cleanly under READ COMMITTED.
--
-- These functions are SECURITY DEFINER and trust their actor/organization/override arguments, so they
-- are executable by service_role only. The app calls them via the admin client after its own
-- session, role and ownership checks. Never grant them to anon or authenticated.

-- 1. Atomic approval / rejection transition
create or replace function public.act_on_approval_atomic(
  p_organization_id uuid,
  p_step_id uuid,
  p_actor_employee_id uuid,
  p_event text,
  p_comment text default null,
  p_hr_override boolean default false,
  p_now timestamptz default now()
)
returns table (
  outcome text,
  request_id uuid,
  request_type text,
  requester_employee_id uuid,
  source_table text,
  source_id uuid,
  step_order smallint,
  next_step_id uuid,
  next_step_order smallint,
  next_approver_employee_id uuid,
  next_due_date timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_step record;
  v_request record;
  v_next record;
  v_source_table text;
  v_source_id uuid;
  v_next_due timestamptz;
begin
  if p_event not in ('approve', 'reject') then
    raise exception 'Unsupported approval event: %', p_event;
  end if;

  -- Locate request_id from step first, then lock approval_requests -> approval_steps in fixed order
  select approval_request_id into v_step
  from public.approval_steps
  where id = p_step_id
    and organization_id = p_organization_id;

  if not found then
    raise exception 'Approval step not found.';
  end if;

  select id, status, request_type, requester_employee_id, payload
  into v_request
  from public.approval_requests
  where id = v_step.approval_request_id
    and organization_id = p_organization_id
  for update;

  if not found then
    raise exception 'Approval request not found.';
  end if;

  select id, step_order, status, approver_employee_id, timeout_days
  into v_step
  from public.approval_steps
  where id = p_step_id
    and organization_id = p_organization_id
  for update;

  if not p_hr_override then
    if p_actor_employee_id is null then
      raise exception 'Employee context is required to action this request.';
    end if;
    if v_step.approver_employee_id is distinct from p_actor_employee_id then
      raise exception 'You are not the approver for this request.';
    end if;
  end if;

  if v_step.status <> 'pending' or v_request.status <> 'pending' then
    raise exception 'This approval step has already been actioned.';
  end if;

  v_source_table := v_request.payload ->> 'sourceTable';
  begin
    v_source_id := nullif(v_request.payload ->> 'sourceId', '')::uuid;
  exception when invalid_text_representation then
    v_source_id := null;
  end;

  if p_event = 'approve' then
    select id, step_order, approver_employee_id, timeout_days
    into v_next
    from public.approval_steps
    where approval_request_id = v_request.id
      and organization_id = p_organization_id
      and step_order > v_step.step_order
    order by step_order asc
    limit 1
    for update;

    if found then
      update public.approval_steps
      set status = 'approved',
          acted_at = p_now,
          comment = p_comment
      where id = v_step.id
        and organization_id = p_organization_id;

      v_next_due := case
        when v_next.timeout_days is not null then p_now + make_interval(days => v_next.timeout_days)
        else null
      end;

      update public.approval_steps
      set status = 'pending',
          due_date = v_next_due
      where id = v_next.id
        and organization_id = p_organization_id;

      return query select
        'step_approved'::text,
        v_request.id,
        v_request.request_type::text,
        v_request.requester_employee_id,
        v_source_table,
        v_source_id,
        v_step.step_order,
        v_next.id,
        v_next.step_order,
        v_next.approver_employee_id,
        v_next_due;
      return;
    end if;

    -- Final approval
    update public.approval_steps
    set status = 'approved',
        acted_at = p_now,
        comment = p_comment
    where id = v_step.id
      and organization_id = p_organization_id;

    update public.approval_requests
    set status = 'approved',
        resolved_at = p_now,
        updated_at = p_now
    where id = v_request.id
      and organization_id = p_organization_id;

    if v_source_table in ('leave_requests', 'claims', 'overtime_requests', 'attendance_requests', 'late_requests', 'replacement_credits')
       and v_source_id is not null then
      if v_source_table = 'leave_requests' then
        update public.leave_requests
        set status = 'approved', updated_at = p_now
        where id = v_source_id and organization_id = p_organization_id;
      else
        execute format(
          'update public.%I set status = $1 where id = $2 and organization_id = $3',
          v_source_table
        ) using 'approved'::public.approval_status, v_source_id, p_organization_id;
      end if;
    end if;

    return query select
      'approved'::text,
      v_request.id,
      v_request.request_type::text,
      v_request.requester_employee_id,
      v_source_table,
      v_source_id,
      v_step.step_order,
      null::uuid,
      null::smallint,
      null::uuid,
      null::timestamptz;
    return;
  end if;

  -- Reject path
  update public.approval_steps
  set status = 'rejected',
      acted_at = p_now,
      comment = p_comment
  where id = v_step.id
    and organization_id = p_organization_id;

  update public.approval_steps
  set status = 'cancelled',
      acted_at = p_now,
      comment = 'Cancelled due to rejection in prior approval step.'
  where approval_request_id = v_request.id
    and organization_id = p_organization_id
    and step_order > v_step.step_order;

  update public.approval_requests
  set status = 'rejected',
      resolved_at = p_now,
      updated_at = p_now
  where id = v_request.id
    and organization_id = p_organization_id;

  if v_source_table in ('leave_requests', 'claims', 'overtime_requests', 'attendance_requests', 'late_requests', 'replacement_credits')
     and v_source_id is not null then
    if v_source_table = 'leave_requests' then
      update public.leave_requests
      set status = 'rejected', updated_at = p_now
      where id = v_source_id and organization_id = p_organization_id;
    else
      execute format(
        'update public.%I set status = $1 where id = $2 and organization_id = $3',
        v_source_table
      ) using 'rejected'::public.approval_status, v_source_id, p_organization_id;
    end if;
  end if;

  return query select
    'rejected'::text,
    v_request.id,
    v_request.request_type::text,
    v_request.requester_employee_id,
    v_source_table,
    v_source_id,
    v_step.step_order,
    null::uuid,
    null::smallint,
    null::uuid,
    null::timestamptz;
end;
$$;

revoke all on function public.act_on_approval_atomic(uuid, uuid, uuid, text, text, boolean, timestamptz) from public, anon, authenticated;
grant execute on function public.act_on_approval_atomic(uuid, uuid, uuid, text, text, boolean, timestamptz) to service_role;

-- 2. Atomic cancel or revoke request transition (locks approval_requests -> approval_steps -> source table)
create or replace function public.cancel_or_revoke_request_atomic(
  p_organization_id uuid,
  p_employee_id uuid,
  p_actor_user_id uuid,
  p_source_table text,
  p_source_id uuid,
  p_action text,
  p_reason text default null,
  p_now timestamptz default now()
)
returns table (
  approval_request_id uuid,
  step_id uuid,
  prior_status text
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_source record;
  v_app_req_id uuid;
  v_step_id uuid;
  v_target_status public.approval_status;
  v_step_comment text;
  v_payload_patch jsonb;
begin
  if p_source_table not in ('leave_requests', 'claims', 'overtime_requests') then
    raise exception 'Unsupported request table: %', p_source_table;
  end if;
  if p_action not in ('cancel', 'revoke') then
    raise exception 'Unsupported action: %', p_action;
  end if;

  execute format(
    'select id, status, approval_request_id from public.%I where id = $1 and employee_id = $2 and organization_id = $3',
    p_source_table
  ) into v_source using p_source_id, p_employee_id, p_organization_id;

  if not found then
    raise exception 'Request not found.';
  end if;

  v_app_req_id := v_source.approval_request_id;

  -- Lock approval_requests first (same lock order as act_on_approval_atomic) to avoid deadlocks
  if v_app_req_id is not null then
    perform 1
    from public.approval_requests
    where id = v_app_req_id
      and organization_id = p_organization_id
    for update;
  end if;

  -- Re-read and lock source row after approval_requests lock
  execute format(
    'select id, status, approval_request_id from public.%I where id = $1 and employee_id = $2 and organization_id = $3 for update',
    p_source_table
  ) into v_source using p_source_id, p_employee_id, p_organization_id;

  if p_action = 'cancel' then
    if p_source_table = 'leave_requests' then
      if v_source.status not in ('pending', 'draft') then
        raise exception 'Cannot cancel a leave request with status "%". Only pending requests can be cancelled.', v_source.status;
      end if;
    else
      if v_source.status <> 'pending' then
        raise exception 'Cannot cancel a request with status "%". Only pending requests can be cancelled.', v_source.status;
      end if;
    end if;
    v_target_status := 'cancelled';
    v_step_comment := case
      when p_reason is not null and length(trim(p_reason)) > 0 then 'Cancelled by employee: ' || p_reason
      else 'Cancelled by employee'
    end;
    v_payload_patch := jsonb_build_object(
      'cancellationReason', p_reason,
      'cancelledByUserId', p_actor_user_id,
      'cancelledAt', p_now
    );
  else
    if v_source.status <> 'approved' then
      raise exception 'Cannot revoke a request with status "%". Only approved requests can be revoked.', v_source.status;
    end if;
    v_target_status := 'revoked';
    v_step_comment := case
      when p_reason is not null and length(trim(p_reason)) > 0 then 'Revoked by employee: ' || p_reason
      else 'Revoked by employee'
    end;
    v_payload_patch := jsonb_build_object(
      'revokeReason', p_reason,
      'revokedByUserId', p_actor_user_id,
      'revokedAt', p_now
    );
  end if;

  if p_source_table = 'leave_requests' then
    update public.leave_requests
    set status = v_target_status, updated_at = p_now
    where id = p_source_id and organization_id = p_organization_id;
  else
    execute format(
      'update public.%I set status = $1 where id = $2 and organization_id = $3',
      p_source_table
    ) using v_target_status, p_source_id, p_organization_id;
  end if;

  if v_app_req_id is not null then
    update public.approval_requests
    set status = v_target_status,
        resolved_at = p_now,
        updated_at = p_now,
        payload = coalesce(payload, '{}'::jsonb) || v_payload_patch
    where id = v_app_req_id
      and organization_id = p_organization_id;

    if p_action = 'cancel' then
      select id into v_step_id
      from public.approval_steps
      where approval_request_id = v_app_req_id
        and organization_id = p_organization_id
        and status = 'pending'
      order by step_order asc
      limit 1
      for update;
    else
      select id into v_step_id
      from public.approval_steps
      where approval_request_id = v_app_req_id
        and organization_id = p_organization_id
      order by step_order desc
      limit 1
      for update;
    end if;

    if v_step_id is not null then
      update public.approval_steps
      set status = v_target_status,
          acted_at = p_now,
          comment = v_step_comment
      where id = v_step_id
        and organization_id = p_organization_id;
    end if;
  end if;

  return query select v_app_req_id, v_step_id, v_source.status::text;
end;
$$;

revoke all on function public.cancel_or_revoke_request_atomic(uuid, uuid, uuid, text, uuid, text, text, timestamptz) from public, anon, authenticated;
grant execute on function public.cancel_or_revoke_request_atomic(uuid, uuid, uuid, text, uuid, text, text, timestamptz) to service_role;

-- 3. Atomic leave creation with employee row lock (serializes overlap, balance, and replacement credit FIFO)
create or replace function public.create_leave_request_atomic(
  p_organization_id uuid,
  p_employee_id uuid,
  p_leave_type_id uuid,
  p_start_date date,
  p_end_date date,
  p_half_day boolean,
  p_days numeric,
  p_reason text default null,
  p_attachment_file_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_emp record;
  v_type record;
  v_overlap_id uuid;
  v_entitlement numeric := 0;
  v_used numeric := 0;
  v_pending numeric := 0;
  v_remaining numeric := 0;
  v_leave_id uuid;
  v_is_replacement boolean := false;
  v_credit record;
  v_consumed numeric;
  v_available numeric;
  v_to_allocate numeric;
  v_take numeric;
  v_total_rep_available numeric := 0;
begin
  -- Serialize concurrent leave submissions per employee
  select id, annual_leave_entitlement, annual_leave_carry_forward
  into v_emp
  from public.employees
  where id = p_employee_id
    and organization_id = p_organization_id
  for update;

  if not found then
    raise exception 'Employee not found.';
  end if;

  select id, name, entitlement_days, is_unpaid
  into v_type
  from public.leave_types
  where id = p_leave_type_id
    and organization_id = p_organization_id;

  if not found then
    raise exception 'Leave type not found.';
  end if;

  -- Overlap check under employee lock
  select id into v_overlap_id
  from public.leave_requests
  where organization_id = p_organization_id
    and employee_id = p_employee_id
    and status in ('pending', 'approved')
    and start_date <= p_end_date
    and end_date >= p_start_date
  limit 1;

  if found then
    raise exception 'You already have an active leave request covering these dates. Please cancel your existing request first before applying again.';
  end if;

  v_is_replacement := lower(v_type.name) like '%replacement%';

  if v_is_replacement then
    -- Compute replacement credit availability across approved credits
    for v_credit in
      select rc.id, rc.credit_days
      from public.replacement_credits rc
      where rc.organization_id = p_organization_id
        and rc.employee_id = p_employee_id
        and rc.status = 'approved'
      order by rc.work_date asc, rc.created_at asc
    loop
      select coalesce(sum(u.days), 0)
      into v_consumed
      from public.replacement_credit_usages u
      join public.leave_requests lr on lr.id = u.leave_request_id
      where u.organization_id = p_organization_id
        and u.replacement_credit_id = v_credit.id
        and lr.status in ('pending', 'approved');

      v_available := greatest(0, round((v_credit.credit_days - v_consumed)::numeric, 2));
      v_total_rep_available := v_total_rep_available + v_available;
    end loop;

    if not coalesce(v_type.is_unpaid, false) and p_days > v_total_rep_available then
      raise exception 'Insufficient leave balance. Remaining: % day(s).', v_total_rep_available;
    end if;
  elsif not coalesce(v_type.is_unpaid, false) then
    select
      coalesce(sum(days) filter (where status = 'approved'), 0),
      coalesce(sum(days) filter (where status = 'pending'), 0)
    into v_used, v_pending
    from public.leave_requests
    where organization_id = p_organization_id
      and employee_id = p_employee_id
      and leave_type_id = p_leave_type_id
      and status in ('pending', 'approved');

    if lower(v_type.name) = 'annual leave' then
      v_entitlement := coalesce(v_emp.annual_leave_entitlement, 14) + coalesce(v_emp.annual_leave_carry_forward, 0);
    else
      v_entitlement := coalesce(v_type.entitlement_days, 0);
    end if;

    v_remaining := greatest(0, v_entitlement - v_used - v_pending);
    if p_days > v_remaining then
      raise exception 'Insufficient leave balance. Remaining: % day(s).', v_remaining;
    end if;
  end if;

  insert into public.leave_requests (
    organization_id,
    employee_id,
    leave_type_id,
    start_date,
    end_date,
    half_day,
    days,
    reason,
    status,
    attachment_file_id
  ) values (
    p_organization_id,
    p_employee_id,
    p_leave_type_id,
    p_start_date,
    p_end_date,
    p_half_day,
    p_days,
    p_reason,
    'pending',
    p_attachment_file_id
  )
  returning id into v_leave_id;

  if v_is_replacement and p_days > 0 then
    v_to_allocate := p_days;
    for v_credit in
      select rc.id, rc.credit_days
      from public.replacement_credits rc
      where rc.organization_id = p_organization_id
        and rc.employee_id = p_employee_id
        and rc.status = 'approved'
      order by rc.work_date asc, rc.created_at asc
    loop
      exit when v_to_allocate <= 0;

      select coalesce(sum(u.days), 0)
      into v_consumed
      from public.replacement_credit_usages u
      join public.leave_requests lr on lr.id = u.leave_request_id
      where u.organization_id = p_organization_id
        and u.replacement_credit_id = v_credit.id
        and u.leave_request_id <> v_leave_id
        and lr.status in ('pending', 'approved');

      v_available := greatest(0, round((v_credit.credit_days - v_consumed)::numeric, 2));
      if v_available > 0 then
        v_take := least(v_to_allocate, v_available);
        insert into public.replacement_credit_usages (
          organization_id,
          employee_id,
          replacement_credit_id,
          leave_request_id,
          days
        ) values (
          p_organization_id,
          p_employee_id,
          v_credit.id,
          v_leave_id,
          round(v_take::numeric, 2)
        );
        v_to_allocate := round((v_to_allocate - v_take)::numeric, 2);
      end if;
    end loop;

    if v_to_allocate > 0 then
      raise exception 'Insufficient replacement credit balance. Requested: % day(s), available: % day(s).', p_days, v_total_rep_available;
    end if;
  end if;

  return v_leave_id;
end;
$$;

revoke all on function public.create_leave_request_atomic(uuid, uuid, uuid, date, date, boolean, numeric, text, uuid) from public, anon, authenticated;
grant execute on function public.create_leave_request_atomic(uuid, uuid, uuid, date, date, boolean, numeric, text, uuid) to service_role;
