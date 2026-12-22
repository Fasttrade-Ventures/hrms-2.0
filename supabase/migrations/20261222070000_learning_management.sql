-- Learning tables are reached only through the service-role functions below.
-- Quiz answers and other people's progress must never be readable by clients.
drop policy courses_org on public.courses;
drop policy course_lessons_org on public.course_lessons;
drop policy course_enrolments_org on public.course_enrolments;
drop policy lesson_completions_org on public.lesson_completions;
revoke all on public.courses, public.course_lessons, public.course_enrolments, public.lesson_completions
  from public, anon, authenticated;
grant all on public.courses, public.course_lessons, public.course_enrolments, public.lesson_completions
  to service_role;

alter table public.courses
  add column description text not null default '' check (char_length(description) <= 1000),
  add column category text not null default 'General'
    check (category in ('Compliance','Safety','Onboarding','Skills','General')),
  add column duration text not null default '' check (char_length(duration) <= 40),
  add column mandatory boolean not null default false,
  -- Existing courses were already visible to the people enrolled in them.
  add column status text not null default 'published' check (status in ('draft','published','archived')),
  add column updated_at timestamptz not null default now();
alter table public.courses alter column status set default 'draft';

alter table public.course_lessons
  add column resource_url text check (resource_url ~ '^https?://\S+$' and char_length(resource_url) <= 500);

create table public.course_lesson_questions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations on delete cascade,
  lesson_id uuid not null references public.course_lessons on delete cascade,
  prompt text not null check (char_length(prompt) between 1 and 300),
  options text[] not null check (cardinality(options) between 2 and 5),
  answer integer not null,
  sort_order integer not null default 0,
  check (answer >= 0 and answer < cardinality(options))
);
create index idx_course_lesson_questions_lesson on public.course_lesson_questions (lesson_id, sort_order);

create table public.course_assignments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations on delete cascade,
  course_id uuid not null references public.courses on delete cascade,
  audience text not null check (audience in ('all','department','people')),
  department_id uuid references public.departments on delete set null,
  due_on date,
  notify boolean not null default true,
  employee_count integer not null default 0,
  created_by uuid references auth.users on delete set null,
  created_at timestamptz not null default now()
);
create index idx_course_assignments_org on public.course_assignments (organization_id, created_at desc);

alter table public.course_enrolments
  add column due_on date,
  -- HR created every existing enrolment.
  add column source text not null default 'assigned' check (source in ('assigned','self')),
  add column assignment_id uuid references public.course_assignments on delete set null,
  add column reminded_on date;
alter table public.course_enrolments alter column source set default 'self';
create index idx_course_enrolments_course on public.course_enrolments (course_id);
create index idx_course_enrolments_assignment on public.course_enrolments (assignment_id);

alter table public.course_lesson_questions enable row level security;
alter table public.course_assignments enable row level security;
revoke all on public.course_lesson_questions, public.course_assignments from public, anon, authenticated;
grant all on public.course_lesson_questions, public.course_assignments to service_role;

-- Progress for active employees only. A course with no lessons is never complete.
create view public.course_progress with (security_invoker = true) as
select en.organization_id, en.course_id, en.employee_id, en.due_on, en.source, en.reminded_on,
  count(l.id)::integer lesson_count, count(lc.id)::integer completed_count,
  case when count(l.id) > 0 and count(l.id) = count(lc.id)
    then (max(lc.completed_at) at time zone o.timezone)::date end completed_on
from public.course_enrolments en
join public.employees e on e.id = en.employee_id and e.organization_id = en.organization_id and e.status = 'active'
join public.organizations o on o.id = en.organization_id
left join public.course_lessons l on l.course_id = en.course_id and l.organization_id = en.organization_id
left join public.lesson_completions lc on lc.lesson_id = l.id and lc.employee_id = en.employee_id
group by en.id, o.timezone;
revoke all on public.course_progress from public, anon, authenticated;
grant select on public.course_progress to service_role;

create function public.learning_data(p_org uuid, p_user uuid, p_portal text)
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare
  actor uuid;
  today date;
  result jsonb;
begin
  select m.employee_id into actor from public.organization_memberships m
    left join public.employees e on e.organization_id = m.organization_id and e.id = m.employee_id and e.status = 'active'
    where m.organization_id = p_org and m.user_id = p_user and case
      when p_portal = 'hr' then m.roles && array['hr_administrator','organization_owner']
        and (m.employee_id is null or e.id is not null)
      when p_portal in ('manager','employee') then e.id is not null and p_portal = any(m.roles)
      else false end;
  if not found then raise exception 'Learning unavailable'; end if;
  select (now() at time zone o.timezone)::date into today from public.organizations o where o.id = p_org;

  if p_portal = 'employee' then
    select jsonb_build_object('portal', p_portal, 'today', today,
      'courses', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', c.id, 'title', c.title, 'description', c.description, 'category', c.category,
          'duration', c.duration, 'mandatory', c.mandatory, 'status', c.status,
          'dueOn', p.due_on, 'completedOn', p.completed_on,
          'lessons', coalesce((
            select jsonb_agg(jsonb_build_object(
              'id', l.id, 'title', l.title, 'body', l.body, 'resourceUrl', l.resource_url,
              'completed', exists(select 1 from public.lesson_completions lc
                where lc.lesson_id = l.id and lc.employee_id = actor),
              'questions', coalesce((
                select jsonb_agg(jsonb_build_object('id', q.id, 'prompt', q.prompt, 'options', to_jsonb(q.options))
                  order by q.sort_order, q.id)
                from public.course_lesson_questions q where q.lesson_id = l.id), '[]'::jsonb))
              order by l.sort_order, l.id)
            from public.course_lessons l where l.course_id = c.id), '[]'::jsonb))
          order by p.completed_on is not null, p.due_on nulls last, c.title)
        from public.course_progress p
        join public.courses c on c.id = p.course_id and c.organization_id = p_org
        where p.organization_id = p_org and p.employee_id = actor and c.status <> 'draft'), '[]'::jsonb),
      'catalogue', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', c.id, 'title', c.title, 'description', c.description, 'category', c.category,
          'duration', c.duration, 'mandatory', c.mandatory,
          'lessonCount', (select count(*) from public.course_lessons l where l.course_id = c.id))
          order by c.title)
        from public.courses c
        where c.organization_id = p_org and c.status = 'published'
          and exists(select 1 from public.course_lessons l where l.course_id = c.id)
          and not exists(select 1 from public.course_enrolments en
            where en.course_id = c.id and en.employee_id = actor)), '[]'::jsonb)
    ) into result;
  elsif p_portal = 'manager' then
    select jsonb_build_object('portal', p_portal, 'today', today,
      'members', (select count(*) from public.employees e where e.organization_id = p_org
        and e.manager_employee_id = actor and e.id <> actor and e.status = 'active'),
      'team', coalesce((
        select jsonb_agg(jsonb_build_object(
          'employeeId', e.id, 'name', e.full_name, 'courseId', c.id, 'title', c.title,
          'mandatory', c.mandatory, 'dueOn', p.due_on, 'lessonCount', p.lesson_count,
          'completedCount', p.completed_count, 'completedOn', p.completed_on,
          'remindedOn', p.reminded_on, 'canRemind', c.status = 'published')
          order by e.full_name, e.id, p.completed_on is not null, p.due_on nulls last, c.title)
        from public.employees e
        join public.course_progress p on p.organization_id = p_org and p.employee_id = e.id
        join public.courses c on c.id = p.course_id and c.status <> 'draft'
        where e.organization_id = p_org and e.manager_employee_id = actor and e.id <> actor
          and e.status = 'active'), '[]'::jsonb)
    ) into result;
  else
    select jsonb_build_object('portal', p_portal, 'today', today,
      'courses', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', c.id, 'title', c.title, 'description', c.description, 'category', c.category,
          'duration', c.duration, 'mandatory', c.mandatory, 'status', c.status,
          'enrolled', (select count(*) from public.course_progress p where p.course_id = c.id),
          'completed', (select count(*) from public.course_progress p
            where p.course_id = c.id and p.completed_on is not null),
          'overdue', (select count(*) from public.course_progress p
            where p.course_id = c.id and p.completed_on is null and p.due_on < today),
          'lessons', coalesce((
            select jsonb_agg(jsonb_build_object(
              'id', l.id, 'title', l.title, 'body', l.body, 'resourceUrl', l.resource_url,
              'questions', coalesce((
                select jsonb_agg(jsonb_build_object('prompt', q.prompt, 'options', to_jsonb(q.options),
                  'answer', q.answer) order by q.sort_order, q.id)
                from public.course_lesson_questions q where q.lesson_id = l.id), '[]'::jsonb))
              order by l.sort_order, l.id)
            from public.course_lessons l where l.course_id = c.id), '[]'::jsonb))
          order by c.status = 'archived', c.updated_at desc, c.id)
        from public.courses c where c.organization_id = p_org), '[]'::jsonb),
      'departments', coalesce((
        select jsonb_agg(jsonb_build_object('id', d.id, 'name', d.name) order by d.name, d.id)
        from public.departments d where d.organization_id = p_org), '[]'::jsonb),
      'employees', coalesce((
        select jsonb_agg(jsonb_build_object('id', e.id, 'name', e.full_name, 'number', e.employee_number,
          'departmentId', e.department_id) order by e.full_name, e.id)
        from public.employees e where e.organization_id = p_org and e.status = 'active'), '[]'::jsonb),
      'assignments', coalesce((
        select jsonb_agg(x.item order by x.created_at desc) from (
          select a.created_at, jsonb_build_object('id', a.id, 'course', c.title, 'audience', a.audience,
            'department', d.name, 'count', a.employee_count, 'dueOn', a.due_on) item
          from public.course_assignments a
          join public.courses c on c.id = a.course_id
          left join public.departments d on d.id = a.department_id
          where a.organization_id = p_org order by a.created_at desc limit 8) x), '[]'::jsonb),
      'completion', coalesce((
        select jsonb_agg(jsonb_build_object('name', x.name, 'total', x.total, 'completed', x.completed,
          'overdue', x.overdue) order by x.name)
        from (
          select coalesce(d.name, 'Unassigned') name, count(*) total, count(p.completed_on) completed,
            count(*) filter (where p.completed_on is null and p.due_on < today) overdue
          from public.course_progress p
          join public.courses c on c.id = p.course_id and c.mandatory and c.status = 'published'
          join public.employees e on e.id = p.employee_id
          left join public.departments d on d.id = e.department_id
          where p.organization_id = p_org
          group by d.id, d.name) x), '[]'::jsonb)
    ) into result;
  end if;
  return result;
end $$;

create function public.learning_valid_lesson(p_lesson jsonb) returns boolean
language plpgsql immutable security invoker set search_path = '' as $$
declare
  q jsonb;
  o jsonb;
begin
  if jsonb_typeof(p_lesson) is distinct from 'object' then return false; end if;
  if coalesce(btrim(p_lesson->>'title'), '') = '' or length(p_lesson->>'title') > 160
    or length(coalesce(p_lesson->>'body', '')) > 20000 then return false; end if;
  if coalesce(p_lesson->>'resourceUrl', '') <> ''
    and ((p_lesson->>'resourceUrl') !~ '^https?://\S+$' or length(p_lesson->>'resourceUrl') > 500) then
    return false;
  end if;
  if coalesce(p_lesson->>'id', '') <> ''
    and (p_lesson->>'id') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;
  if jsonb_typeof(coalesce(p_lesson->'questions', '[]'::jsonb)) <> 'array' then return false; end if;
  if jsonb_array_length(coalesce(p_lesson->'questions', '[]'::jsonb)) > 10 then return false; end if;
  for q in select value from jsonb_array_elements(coalesce(p_lesson->'questions', '[]'::jsonb)) loop
    if jsonb_typeof(q) is distinct from 'object' then return false; end if;
    if coalesce(btrim(q->>'prompt'), '') = '' or length(q->>'prompt') > 300 then return false; end if;
    if jsonb_typeof(q->'options') is distinct from 'array' then return false; end if;
    if jsonb_array_length(q->'options') not between 2 and 5 then return false; end if;
    if jsonb_typeof(q->'answer') is distinct from 'number' or (q->>'answer') !~ '^[0-9]$' then return false; end if;
    if (q->>'answer')::integer >= jsonb_array_length(q->'options') then return false; end if;
    for o in select value from jsonb_array_elements(q->'options') loop
      if jsonb_typeof(o) <> 'string' or btrim(o #>> '{}') = '' or length(o #>> '{}') > 200 then
        return false;
      end if;
    end loop;
  end loop;
  return true;
end $$;

create function public.learning_action(p_org uuid, p_user uuid, p_command jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  cmd text := p_command->>'type';
  actor uuid;
  access_roles text[];
  today date;
  v_course public.courses%rowtype;
  v_lesson public.course_lessons%rowtype;
  v_lesson_id uuid;
  v_target uuid;
  v_answers jsonb;
  v_correct integer;
  v_total integer;
  v_item jsonb;
  v_entry jsonb;
  v_kept uuid[];
  v_index integer;
  v_assignment uuid;
  v_count integer;
  v_due date;
  v_dept uuid;
  v_done date;
begin
  select m.employee_id, m.roles into actor, access_roles from public.organization_memberships m
    where m.organization_id = p_org and m.user_id = p_user;
  if not found then raise exception 'Not a member'; end if;
  if actor is not null then
    perform 1 from public.employees where organization_id = p_org and id = actor and status = 'active';
    if not found then actor := null; end if;
  end if;
  select (now() at time zone o.timezone)::date into today from public.organizations o where o.id = p_org;

  if cmd = 'enrol' then
    if actor is null or not ('employee' = any(access_roles)) then raise exception 'Employee only'; end if;
    perform 1 from public.courses c
      where c.id = (p_command->>'courseId')::uuid and c.organization_id = p_org and c.status = 'published'
        and exists(select 1 from public.course_lessons l where l.course_id = c.id);
    if not found then raise exception 'Course unavailable'; end if;
    insert into public.course_enrolments(organization_id, course_id, employee_id, source)
      values (p_org, (p_command->>'courseId')::uuid, actor, 'self')
      on conflict (course_id, employee_id) do nothing;
    return '{}'::jsonb;

  elsif cmd in ('check', 'complete') then
    if actor is null or not ('employee' = any(access_roles)) then raise exception 'Employee only'; end if;
    select l.* into v_lesson from public.course_lessons l
      join public.courses c on c.id = l.course_id and c.status <> 'draft'
      join public.course_enrolments en on en.course_id = l.course_id and en.employee_id = actor
      where l.id = (p_command->>'lessonId')::uuid and l.organization_id = p_org;
    if not found then raise exception 'Lesson unavailable'; end if;
    v_answers := coalesce(p_command->'answers', '[]'::jsonb);
    if jsonb_typeof(v_answers) <> 'array' then raise exception 'Invalid answers'; end if;
    select count(*)::integer, count(*) filter (where v_answers->>(r.n - 1)::integer = r.answer::text)::integer
      into v_total, v_correct
      from (select q.answer, row_number() over (order by q.sort_order, q.id) n
        from public.course_lesson_questions q where q.lesson_id = v_lesson.id) r;
    if v_total > 0 and jsonb_array_length(v_answers) <> v_total then raise exception 'Answer every question'; end if;
    if cmd = 'check' then
      return jsonb_build_object('passed', v_correct = v_total, 'correct', v_correct, 'total', v_total);
    end if;
    if v_correct < v_total then raise exception 'Knowledge check not passed'; end if;
    if exists(select 1 from public.course_lessons l
        where l.course_id = v_lesson.course_id and (l.sort_order, l.id) < (v_lesson.sort_order, v_lesson.id)
          and not exists(select 1 from public.lesson_completions lc
            where lc.lesson_id = l.id and lc.employee_id = actor)) then
      raise exception 'Finish earlier lessons first';
    end if;
    insert into public.lesson_completions(organization_id, lesson_id, employee_id)
      values (p_org, v_lesson.id, actor) on conflict (lesson_id, employee_id) do nothing;
    select p.completed_on into v_done from public.course_progress p
      where p.course_id = v_lesson.course_id and p.employee_id = actor;
    return jsonb_build_object('courseComplete', v_done is not null);

  elsif cmd = 'remind' then
    if actor is null or not ('manager' = any(access_roles)) then raise exception 'Manager only'; end if;
    v_target := (p_command->>'employeeId')::uuid;
    update public.course_enrolments en set reminded_on = today
      from public.employees e, public.courses c
      where en.organization_id = p_org and en.employee_id = v_target
        and en.course_id = (p_command->>'courseId')::uuid
        and e.id = en.employee_id and e.organization_id = p_org and e.status = 'active'
        and e.manager_employee_id = actor and e.id <> actor
        and c.id = en.course_id and c.status = 'published'
        and en.reminded_on is distinct from today
        and exists(select 1 from public.course_progress p
          where p.course_id = en.course_id and p.employee_id = en.employee_id and p.completed_on is null);
    if not found then
      if exists(select 1 from public.course_enrolments en
          join public.employees e on e.id = en.employee_id and e.manager_employee_id = actor
          where en.organization_id = p_org and en.employee_id = v_target
            and en.course_id = (p_command->>'courseId')::uuid and en.reminded_on = today) then
        raise exception 'Already reminded today';
      end if;
      raise exception 'Reminder unavailable';
    end if;
    perform public.performance_cycle_notify(p_org, v_target, 'employee', 'learning.reminder',
      (p_command->>'courseId') || ':' || today);
    return '{}'::jsonb;

  elsif cmd = 'save' then
    if not (access_roles && array['hr_administrator','organization_owner']) then raise exception 'HR only'; end if;
    v_item := p_command->'course';
    if jsonb_typeof(v_item) is distinct from 'object' then raise exception 'Invalid course'; end if;
    if jsonb_typeof(v_item->'lessons') is distinct from 'array'
      or jsonb_typeof(v_item->'mandatory') is distinct from 'boolean' then raise exception 'Invalid course'; end if;
    if coalesce(btrim(v_item->>'title'), '') = '' or length(v_item->>'title') > 160
      or length(coalesce(v_item->>'description', '')) > 1000 or length(coalesce(v_item->>'duration', '')) > 40
      or coalesce(v_item->>'category', '') not in ('Compliance','Safety','Onboarding','Skills','General')
      or coalesce(v_item->>'status', '') not in ('draft','published','archived')
      or jsonb_array_length(v_item->'lessons') > 50 then
      raise exception 'Invalid course';
    end if;
    if v_item->>'status' = 'published' and jsonb_array_length(v_item->'lessons') = 0 then
      raise exception 'Add a lesson before publishing';
    end if;
    if exists(select 1 from jsonb_array_elements(v_item->'lessons') l
        where not public.learning_valid_lesson(l.value)) then
      raise exception 'Invalid lesson';
    end if;
    if coalesce(v_item->>'id', '') <> '' then
      select * into v_course from public.courses
        where id = (v_item->>'id')::uuid and organization_id = p_org for update;
      if not found then raise exception 'Course unavailable'; end if;
      update public.courses set title = btrim(v_item->>'title'),
        description = btrim(coalesce(v_item->>'description', '')), category = v_item->>'category',
        duration = btrim(coalesce(v_item->>'duration', '')), mandatory = (v_item->>'mandatory')::boolean,
        status = v_item->>'status', updated_at = now()
        where id = v_course.id;
    else
      insert into public.courses(organization_id, title, description, category, duration, mandatory, status)
        values (p_org, btrim(v_item->>'title'), btrim(coalesce(v_item->>'description', '')),
          v_item->>'category', btrim(coalesce(v_item->>'duration', '')), (v_item->>'mandatory')::boolean,
          v_item->>'status')
        returning * into v_course;
    end if;
    select coalesce(array_agg((l.value->>'id')::uuid), '{}') into v_kept
      from jsonb_array_elements(v_item->'lessons') l where coalesce(l.value->>'id', '') <> '';
    if cardinality(v_kept) <> (select count(distinct k) from unnest(v_kept) k)
      or exists(select 1 from unnest(v_kept) k where not exists(
        select 1 from public.course_lessons x where x.id = k and x.course_id = v_course.id)) then
      raise exception 'Lesson unavailable';
    end if;
    delete from public.course_lessons where course_id = v_course.id and not (id = any(v_kept));
    v_index := 0;
    for v_entry in select value from jsonb_array_elements(v_item->'lessons') loop
      if coalesce(v_entry->>'id', '') <> '' then
        v_lesson_id := (v_entry->>'id')::uuid;
        update public.course_lessons set title = btrim(v_entry->>'title'), body = coalesce(v_entry->>'body', ''),
          resource_url = nullif(btrim(coalesce(v_entry->>'resourceUrl', '')), ''), sort_order = v_index
          where id = v_lesson_id;
      else
        insert into public.course_lessons(organization_id, course_id, title, body, resource_url, sort_order)
          values (p_org, v_course.id, btrim(v_entry->>'title'), coalesce(v_entry->>'body', ''),
            nullif(btrim(coalesce(v_entry->>'resourceUrl', '')), ''), v_index)
          returning id into v_lesson_id;
      end if;
      delete from public.course_lesson_questions where lesson_id = v_lesson_id;
      insert into public.course_lesson_questions(organization_id, lesson_id, prompt, options, answer, sort_order)
        select p_org, v_lesson_id, btrim(q.value->>'prompt'),
          array(select btrim(o.value) from jsonb_array_elements_text(q.value->'options') with ordinality o(value, n)
            order by o.n),
          (q.value->>'answer')::integer, (q.n - 1)::integer
        from jsonb_array_elements(coalesce(v_entry->'questions', '[]'::jsonb)) with ordinality q(value, n);
      v_index := v_index + 1;
    end loop;
    return jsonb_build_object('id', v_course.id);

  elsif cmd = 'assign' then
    if not (access_roles && array['hr_administrator','organization_owner']) then raise exception 'HR only'; end if;
    select * into v_course from public.courses
      where id = (p_command->>'courseId')::uuid and organization_id = p_org and status = 'published';
    if not found then raise exception 'Course unavailable'; end if;
    if coalesce(p_command->>'audience', '') not in ('all','department','people')
      or jsonb_typeof(p_command->'notify') is distinct from 'boolean' then
      raise exception 'Invalid assignment';
    end if;
    if coalesce(p_command->>'dueOn', '') <> '' then
      if (p_command->>'dueOn') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then raise exception 'Invalid assignment'; end if;
      v_due := (p_command->>'dueOn')::date;
      if v_due < today then raise exception 'Due date is in the past'; end if;
    end if;
    if p_command->>'audience' = 'department' then
      select d.id into v_dept from public.departments d
        where d.id = (p_command->>'departmentId')::uuid and d.organization_id = p_org;
      if not found then raise exception 'Invalid assignment'; end if;
    end if;
    if p_command->>'audience' = 'people' then
      if jsonb_typeof(p_command->'employeeIds') is distinct from 'array' then raise exception 'Invalid assignment'; end if;
      if jsonb_array_length(p_command->'employeeIds') not between 1 and 500 then raise exception 'Invalid assignment'; end if;
    end if;
    insert into public.course_assignments(organization_id, course_id, audience, department_id, due_on, notify, created_by)
      values (p_org, v_course.id, p_command->>'audience', v_dept, v_due, (p_command->>'notify')::boolean, p_user)
      returning id into v_assignment;
    with targets as (
      select e.id from public.employees e
      where e.organization_id = p_org and e.status = 'active'
        and (p_command->>'audience' = 'all'
          or (p_command->>'audience' = 'department' and e.department_id = v_dept)
          or (p_command->>'audience' = 'people' and e.id::text in (
            select jsonb_array_elements_text(case when p_command->>'audience' = 'people'
              then p_command->'employeeIds' else '[]'::jsonb end))))
    ), upserted as (
      insert into public.course_enrolments as en(organization_id, course_id, employee_id, due_on, source, assignment_id)
        select p_org, v_course.id, t.id, v_due, 'assigned', v_assignment from targets t
      on conflict (course_id, employee_id) do update
        set due_on = excluded.due_on, source = 'assigned', assignment_id = excluded.assignment_id
      returning en.employee_id
    )
    select count(*)::integer into v_count from upserted;
    if v_count = 0 then raise exception 'No employees match'; end if;
    update public.course_assignments set employee_count = v_count where id = v_assignment;
    if (p_command->>'notify')::boolean then
      perform public.performance_cycle_notify(p_org, en.employee_id, 'employee', 'learning.assigned', v_assignment::text)
        from public.course_enrolments en where en.assignment_id = v_assignment;
    end if;
    return jsonb_build_object('count', v_count);
  end if;
  raise exception 'Learning action unavailable';
end $$;

revoke execute on function public.learning_data(uuid, uuid, text), public.learning_valid_lesson(jsonb),
  public.learning_action(uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.learning_data(uuid, uuid, text), public.learning_valid_lesson(jsonb),
  public.learning_action(uuid, uuid, jsonb) to service_role;
