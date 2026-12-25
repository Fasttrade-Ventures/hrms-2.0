-- act_on_approval_atomic and cancel_or_revoke_request_atomic return columns named like the
-- table columns they query (request_type, step_order, approval_request_id). PL/pgSQL treats
-- those references as ambiguous and every call failed. Resolve them to the table columns.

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
#variable_conflict use_column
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
#variable_conflict use_column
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
