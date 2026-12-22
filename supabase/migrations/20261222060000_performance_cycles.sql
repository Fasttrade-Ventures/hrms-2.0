-- Legacy notes are read-only. Authorship alone gives no continuing access.
drop policy performance_checkins_org on public.performance_checkins;
revoke all on public.performance_checkins from public,anon,authenticated;
grant select on public.performance_checkins to authenticated;
create policy performance_checkins_participants on public.performance_checkins
for select to authenticated using (exists (
  select 1 from public.organization_memberships m
  join public.employees a on a.organization_id=m.organization_id and a.id=m.employee_id
  join public.employees e on e.organization_id=m.organization_id
    and e.id=performance_checkins.employee_id
  where m.organization_id=performance_checkins.organization_id and m.user_id=(select auth.uid())
    and a.status='active' and e.status='active'
    and ((e.id=a.id and 'employee'=any(m.roles))
      or (e.manager_employee_id=a.id and e.id<>a.id and 'manager'=any(m.roles)))
));

create table public.performance_cycle_settings (
  organization_id uuid primary key references public.organizations on delete cascade,
  rollout_at timestamptz not null,
  enabled boolean not null default true,
  frequency text not null default 'fortnightly' check (frequency in ('weekly','fortnightly','monthly')),
  reminder_days integer default 2 check (reminder_days between 0 and 2),
  questions jsonb not null default '["What went well?","What needs attention?","What will you focus on next?"]'
);

-- Anchor the first due date even for employees who never open the form.
insert into public.performance_cycle_settings(organization_id,rollout_at)
  select id,now() from public.organizations;
create function public.performance_cycle_init() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  insert into public.performance_cycle_settings(organization_id,rollout_at) values(new.id,now());
  return new;
end $$;
create trigger performance_cycle_defaults after insert on public.organizations
  for each row execute function public.performance_cycle_init();

create table public.performance_cycles (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations on delete cascade,
  employee_id uuid not null references public.employees on delete cascade,
  starts_on date not null,
  due_on date not null check (due_on>=starts_on),
  status text not null check (status in ('draft','submitted','in_review','completed')),
  questions jsonb not null,
  answers jsonb not null,
  mood text not null check (mood in ('','Struggling','Low','Okay','Good','Great')),
  workload text not null check (workload in ('','Light','Balanced','Heavy')),
  support boolean not null,
  reviewer_id uuid references public.employees on delete set null,
  feedback text not null default '',
  completed_on date,
  check ((status='completed')=(completed_on is not null)),
  unique (organization_id,employee_id,due_on)
);
create unique index performance_one_open_cycle on public.performance_cycles(organization_id,employee_id)
  where status<>'completed';
create index performance_cycles_reviewer on public.performance_cycles(reviewer_id);

create table public.performance_cycle_tasks (
  id uuid primary key default gen_random_uuid(),
  cycle_id uuid not null references public.performance_cycles on delete cascade,
  owner_id uuid not null references public.employees on delete cascade,
  body text not null check (char_length(body) between 1 and 500),
  due_on date not null,
  done boolean not null default false
);
create index performance_tasks_cycle on public.performance_cycle_tasks(cycle_id);
create index performance_tasks_owner on public.performance_cycle_tasks(owner_id);

alter table public.performance_cycle_settings enable row level security;
alter table public.performance_cycles enable row level security;
alter table public.performance_cycle_tasks enable row level security;
revoke all on public.performance_cycle_settings, public.performance_cycles, public.performance_cycle_tasks
  from public,anon,authenticated;
grant all on public.performance_cycle_settings, public.performance_cycles, public.performance_cycle_tasks
  to service_role;

-- One calendar for reads, stale-form checks and cron. Only a saved cycle
-- freezes dates/questions. A late review starts the next interval on completion.
create view public.performance_cycle_calendar with (security_invoker=true) as
select e.organization_id,e.id employee_id,e.full_name,e.department_id,boss.id manager_employee_id,
  s.enabled,s.reminder_days,local_day.today,
  coalesce(c.questions,s.questions) questions,
  coalesce(c.starts_on,anchor.last_on+1,case s.frequency
    when 'weekly' then dates.due_on-6
    when 'monthly' then (dates.due_on-interval '1 month')::date+1
    else dates.due_on-13 end) starts_on,dates.due_on,
  c.id open_id,c.status open_status,
  -- Open the next form in time to act on its scheduled reminder.
  case when c.id is null and local_day.today<dates.due_on-coalesce(s.reminder_days,0)
    then last_cycle.id end recent_id
from public.employees e
left join public.employees boss on boss.id=e.manager_employee_id and boss.organization_id=e.organization_id
  and boss.id<>e.id and boss.status='active'
  and exists(select 1 from public.organization_memberships m where m.organization_id=e.organization_id
    and m.employee_id=boss.id and 'manager'=any(m.roles))
join public.organizations o on o.id=e.organization_id
join public.performance_cycle_settings s on s.organization_id=e.organization_id
cross join lateral (select (now() at time zone o.timezone)::date today) local_day
left join public.performance_cycles c on c.organization_id=e.organization_id
  and c.employee_id=e.id and c.status<>'completed'
left join lateral (
  select h.id,h.completed_on from public.performance_cycles h
  where h.organization_id=e.organization_id and h.employee_id=e.id and h.status='completed'
  order by h.due_on desc limit 1
) last_cycle on true
cross join lateral (
  select coalesce(last_cycle.completed_on,(
    select max(l.met_on) from public.performance_checkins l
    where l.organization_id=e.organization_id and l.employee_id=e.id
  )) last_on
) anchor
cross join lateral (
  select coalesce(c.due_on,case s.frequency
    when 'weekly' then anchor.last_on+7
    when 'monthly' then (anchor.last_on+interval '1 month')::date
    else anchor.last_on+14 end,
    (greatest(s.rollout_at,e.created_at) at time zone o.timezone)::date) due_on
) dates
where e.status='active' and exists(select 1 from public.organization_memberships m
  where m.organization_id=e.organization_id and m.employee_id=e.id and 'employee'=any(m.roles));
revoke all on public.performance_cycle_calendar from public,anon,authenticated;
grant select on public.performance_cycle_calendar to service_role;

create function public.performance_cycle_data(p_org uuid,p_user uuid,p_portal text)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare
  actor uuid;
  result jsonb;
begin
  select m.employee_id into actor from public.organization_memberships m
    left join public.employees e on e.organization_id=m.organization_id and e.id=m.employee_id and e.status='active'
    where m.organization_id=p_org and m.user_id=p_user and case
      when p_portal='hr' then m.roles && array['hr_administrator','organization_owner']
        and (m.employee_id is null or e.id is not null)
      when p_portal in ('manager','employee') then e.id is not null and p_portal=any(m.roles)
      else false end;
  if not found then raise exception 'Check-in portal unavailable'; end if;

  with people as (
    select * from public.performance_cycle_calendar
    where organization_id=p_org and (
      (p_portal='employee' and employee_id=actor)
      or (p_portal='manager' and manager_employee_id=actor and employee_id<>actor))
  ), visible as (
    select c.*,p.full_name from people p join public.performance_cycles c
      on c.organization_id=p_org and c.employee_id=p.employee_id
    where p_portal='employee' or c.status<>'draft'
  ), tasks as (
    select t.cycle_id,t.due_on,t.id,jsonb_build_object(
      'id',t.id,'text',t.body,'due',t.due_on,'done',t.done,
      'owner',jsonb_build_object('id',a.id,'name',a.full_name)) item
    from visible c join public.performance_cycle_tasks t on t.cycle_id=c.id
    join public.employees a on a.id=t.owner_id and a.organization_id=p_org
  ), entries as (
    select c.employee_id,c.id,c.due_on,c.status,jsonb_build_object(
      'id',c.id,'start',c.starts_on,'due',c.due_on,'status',c.status,
      'questions',c.questions,'answers',c.answers,'mood',c.mood,'workload',c.workload,
      'support',c.support,'author',c.full_name,
      'feedback',case when c.status='completed' or (p_portal='manager' and c.reviewer_id=actor)
        then c.feedback else '' end,
      'tasks',array(select t.item from tasks t where t.cycle_id=c.id order by t.due_on,t.id)
    ) item from visible c
    union all
    select l.employee_id,l.id,l.met_on,'legacy',jsonb_build_object(
      'id',l.id,'start',l.met_on,'due',l.met_on,'status','legacy','author',a.full_name,
      'questions',array['Check-in note'],'answers',array[l.body],'mood','','workload','',
      'support',false,'feedback','','tasks','[]'::jsonb)
    from people p join public.performance_checkins l on l.organization_id=p_org and l.employee_id=p.employee_id
    join public.employees a on a.organization_id=p_org and a.id=l.author_employee_id
  )
  select jsonb_build_object(
    'portal',p_portal,'today',(now() at time zone o.timezone)::date,
    'viewer',case when a.id is not null then jsonb_build_object('id',a.id,'name',a.full_name) end,
    'manager',case when boss.id is not null then jsonb_build_object('id',boss.id,'name',boss.full_name) end,
    'settings',jsonb_build_object('enabled',s.enabled,'frequency',s.frequency,
      'questions',s.questions,'reminderDays',s.reminder_days),
    'members',array(
      select jsonb_build_object('id',p.employee_id,'name',p.full_name,'start',p.starts_on,'due',p.due_on,
        'current',(select x.item from entries x where x.employee_id=p.employee_id
          and x.id=coalesce(p.open_id,p.recent_id) and x.status<>'legacy'),
        'history',array(select x.item from entries x where x.employee_id=p.employee_id
          and x.status in ('completed','legacy') order by x.due_on desc,x.id))
      from people p order by p.full_name,p.employee_id),
    'tasks',array(select t.item from tasks t order by t.due_on,t.id),
    'departments',array(
      select jsonb_build_object('name',coalesce(d.name,'Unassigned'),'total',count(*),
        'completed',count(p.recent_id))
      from public.performance_cycle_calendar p
      left join public.departments d on d.id=p.department_id and d.organization_id=p_org
      where p_portal='hr' and p.organization_id=p_org and p.manager_employee_id is not null
      group by d.id,d.name order by d.name,d.id)
  ) into result from public.organizations o
  join public.performance_cycle_settings s on s.organization_id=o.id
  left join public.employees a on a.id=actor and a.organization_id=o.id
  left join public.employees boss on p_portal='employee' and boss.id=a.manager_employee_id
    and boss.organization_id=o.id and boss.status='active' and boss.id<>actor
    and exists(select 1 from people p where p.manager_employee_id=boss.id)
  where o.id=p_org;
  return result;
end $$;

create function public.performance_cycle_notify(
  p_org uuid,p_target uuid,p_portal text,p_template text,p_key text
) returns integer language plpgsql security invoker set search_path='' as $$
declare
  sent integer;
begin
  insert into public.notification_outbox(organization_id,recipient_user_id,channel,template,payload,idempotency_key)
    select p_org,m.user_id,'in_app',p_template,jsonb_build_object('portal',p_portal),
      p_template||':'||p_target||':'||p_key||':'||m.user_id
    from public.organization_memberships m join public.employees e
      on e.id=m.employee_id and e.organization_id=m.organization_id and e.status='active'
    where m.organization_id=p_org and m.employee_id=p_target and p_portal=any(m.roles)
    on conflict (organization_id,idempotency_key) do nothing;
  get diagnostics sent=row_count;
  return sent;
end $$;

create function public.performance_cycle_action(p_org uuid,p_user uuid,p_command jsonb)
returns void language plpgsql security invoker set search_path='' as $$
declare
  cmd text:=p_command->>'type';
  cfg jsonb:=p_command->'settings';
  actor uuid;
  access_roles text[];
  target uuid;
  task_owner uuid;
  task_id uuid;
  cycle public.performance_cycles%rowtype;
  cal public.performance_cycle_calendar%rowtype;
  sending boolean;
  task_due date;
begin
  select employee_id,roles into actor,access_roles from public.organization_memberships
    where organization_id=p_org and user_id=p_user for share;
  if not found then raise exception 'Not a member'; end if;
  if actor is not null and cmd is distinct from 'save' then
    perform 1 from public.employees where organization_id=p_org and id=actor and status='active' for share;
    if not found then raise exception 'Inactive employee'; end if;
  end if;

  if cmd='settings' then
    if not (access_roles && array['hr_administrator','organization_owner']) then raise exception 'HR only'; end if;
    if jsonb_typeof(cfg->'enabled') is distinct from 'boolean'
      or coalesce(cfg->>'frequency','') not in ('weekly','fortnightly','monthly')
      or coalesce((cfg->'reminderDays')::text,'') not in ('null','0','1','2')
      or jsonb_typeof(cfg->'questions') is distinct from 'array'
      or jsonb_array_length(cfg->'questions') not between 1 and 10
      or exists(select 1 from jsonb_array_elements(cfg->'questions') q
        where jsonb_typeof(q)<>'string' or (q#>>'{}') !~ '\S' or length(q#>>'{}')>160)
      then raise exception 'Invalid check-in settings'; end if;
    update public.performance_cycle_settings set enabled=(cfg->>'enabled')::boolean,
      frequency=cfg->>'frequency',reminder_days=(cfg->>'reminderDays')::integer,questions=cfg->'questions'
      where organization_id=p_org;
    return;
  end if;

  if actor is null then raise exception 'Employee required'; end if;
  if cmd='save' and access_roles @> array['employee'] then
    target:=actor;
  elsif cmd='remind' and access_roles @> array['manager'] then
    target:=(p_command->>'employeeId')::uuid;
  elsif cmd in ('review','addTask') and access_roles @> array['manager'] then
    select employee_id into target from public.performance_cycles
      where organization_id=p_org and id=(p_command->>'id')::uuid and status in ('submitted','in_review');
  elsif cmd='toggleTask' and jsonb_typeof(p_command->'done')='boolean' then
    update public.performance_cycle_tasks t set done=(p_command->>'done')::boolean
      from public.performance_cycles c join public.employees e
        on e.organization_id=c.organization_id and e.id=c.employee_id and e.status='active'
      where t.id=(p_command->>'id')::uuid and t.owner_id=actor and t.cycle_id=c.id
        and c.organization_id=p_org and c.status<>'draft'
        and ((actor=e.id and 'employee'=any(access_roles))
          or (actor=e.manager_employee_id and actor<>e.id and 'manager'=any(access_roles)));
    if not found then raise exception 'Task unavailable'; end if;
    return;
  else
    raise exception 'Check-in action unavailable';
  end if;

  -- Serialize even the first save (there may be no cycle row to lock yet).
  perform 1 from public.employees where organization_id=p_org and id=target and status='active'
    and (cmd='save' or (manager_employee_id=actor and id<>actor)) for no key update;
  if not found then raise exception 'Check-in unavailable'; end if;
  perform 1 from public.performance_cycle_settings where organization_id=p_org for share;
  select * into strict cal from public.performance_cycle_calendar where organization_id=p_org and employee_id=target;
  if cmd in ('save','remind') then
    if not cal.enabled or cal.manager_employee_id is null
      or coalesce(cal.open_status,'draft')<>'draft' or cal.recent_id is not null
      then raise exception 'Check-in is not open'; end if;
    if cmd='remind' then
      if public.performance_cycle_notify(p_org,target,'employee','checkin.reminder',
        cal.due_on||':manual:'||cal.today)=0 then raise exception 'Already reminded today'; end if;
      return;
    end if;
    if (p_command->>'start') is distinct from cal.starts_on::text
      or (p_command->>'due') is distinct from cal.due_on::text
      or p_command->'questions' is distinct from cal.questions
      then raise exception 'Check-in changed. Refresh and try again.'; end if;
    if jsonb_typeof(p_command->'submit') is distinct from 'boolean'
      or jsonb_typeof(p_command->'support') is distinct from 'boolean'
      or jsonb_typeof(p_command->'mood') is distinct from 'string'
      or jsonb_typeof(p_command->'workload') is distinct from 'string'
      or jsonb_typeof(p_command->'answers') is distinct from 'array'
      or jsonb_array_length(p_command->'answers')<>jsonb_array_length(cal.questions)
      then raise exception 'Invalid check-in'; end if;
    sending:=(p_command->>'submit')::boolean;
    if (sending and (p_command->>'mood'='' or p_command->>'workload'=''))
      or exists(select 1 from jsonb_array_elements(p_command->'answers') a
        where jsonb_typeof(a)<>'string' or length(a#>>'{}')>1000 or (sending and (a#>>'{}') !~ '\S'))
      then raise exception 'Check your answers, mood and workload'; end if;
    insert into public.performance_cycles as existing
      (organization_id,employee_id,starts_on,due_on,status,questions,answers,mood,workload,support)
    values (p_org,target,cal.starts_on,cal.due_on,case when sending then 'submitted' else 'draft' end,
      cal.questions,p_command->'answers',p_command->>'mood',p_command->>'workload',(p_command->>'support')::boolean)
    on conflict (organization_id,employee_id,due_on) do update set
      status=excluded.status,answers=excluded.answers,mood=excluded.mood,workload=excluded.workload,
      support=excluded.support where existing.status='draft'
    returning * into cycle;
    if not found then raise exception 'Check-in already submitted'; end if;
    if sending and cal.manager_employee_id<>actor then
      perform public.performance_cycle_notify(p_org,cal.manager_employee_id,'manager','checkin.submitted',cycle.id::text);
    end if;
    return;
  end if;

  select * into cycle from public.performance_cycles where id=cal.open_id
    and id=(p_command->>'id')::uuid and status in ('submitted','in_review') for update;
  if not found then raise exception 'Review unavailable'; end if;
  if cmd='review' then
    if jsonb_typeof(p_command->'complete') is distinct from 'boolean'
      or jsonb_typeof(p_command->'feedback') is distinct from 'string'
      or length(p_command->>'feedback')>2000
      or (p_command->'complete'='true'::jsonb and (p_command->>'feedback') !~ '\S')
      then raise exception 'Invalid review'; end if;
    sending:=(p_command->>'complete')::boolean;
    update public.performance_cycles set reviewer_id=actor,feedback=p_command->>'feedback',
      status=case when sending then 'completed' else 'in_review' end,
      completed_on=case when sending then cal.today end where id=cycle.id;
    if sending then
      perform public.performance_cycle_notify(p_org,target,'employee','checkin.completed',cycle.id::text);
    end if;
  else
    task_owner:=(p_command->>'ownerId')::uuid;
    if task_owner is null or task_owner not in (actor,target)
      or jsonb_typeof(p_command->'text') is distinct from 'string' or (p_command->>'text') !~ '\S'
      or coalesce(p_command->>'due','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
      then raise exception 'Invalid task'; end if;
    task_due:=(p_command->>'due')::date;
    if task_due<cal.today then raise exception 'Task due date is in the past'; end if;
    insert into public.performance_cycle_tasks(cycle_id,owner_id,body,due_on)
      values(cycle.id,task_owner,btrim(p_command->>'text'),task_due) returning id into task_id;
    perform public.performance_cycle_notify(p_org,task_owner,
      case when task_owner=actor then 'manager' else 'employee' end,'checkin.task',task_id::text);
  end if;
end $$;

create function public.performance_cycle_reminders() returns integer
language plpgsql security invoker set search_path='' as $$
declare
  candidate record;
  cal public.performance_cycle_calendar%rowtype;
  sent integer:=0;
begin
  for candidate in
    select p.organization_id,p.employee_id from public.performance_cycle_calendar p
    join public.employees e on e.id=p.employee_id
    join public.organizations o on o.id=p.organization_id
    where p.enabled and p.manager_employee_id is not null
      and o.product_tier in ('professional','enterprise')
      and coalesce(o.module_flags->>'performance','true')='true'
      and p.today>=p.due_on-p.reminder_days and coalesce(p.open_status,'draft')='draft'
    order by p.organization_id,p.employee_id for no key update of e skip locked
  loop
    -- Recheck after taking the same employee lock as save/submit.
    select * into cal from public.performance_cycle_calendar
      where organization_id=candidate.organization_id and employee_id=candidate.employee_id;
    if cal.enabled and cal.manager_employee_id is not null
      and cal.today>=cal.due_on-cal.reminder_days and coalesce(cal.open_status,'draft')='draft' then
      sent:=sent+public.performance_cycle_notify(cal.organization_id,cal.employee_id,
        'employee','checkin.reminder',cal.due_on||':automatic');
    end if;
  end loop;
  return sent;
end $$;

revoke execute on function public.performance_cycle_init(),
  public.performance_cycle_data(uuid,uuid,text), public.performance_cycle_action(uuid,uuid,jsonb),
  public.performance_cycle_notify(uuid,uuid,text,text,text), public.performance_cycle_reminders()
  from public,anon,authenticated;
grant execute on function public.performance_cycle_init(),
  public.performance_cycle_data(uuid,uuid,text), public.performance_cycle_action(uuid,uuid,jsonb),
  public.performance_cycle_notify(uuid,uuid,text,text,text), public.performance_cycle_reminders()
  to service_role;
