begin;
select plan(1);

create function pg_temp.expect_fail(q text, want text) returns void language plpgsql as $f$
begin
  execute q;
  raise exception 'Expected failure containing: %', want;
exception when others then
  if sqlerrm not like '%' || want || '%' then
    raise exception 'Wrong error: % (wanted %)', sqlerrm, want;
  end if;
end $f$;

create function pg_temp.act(org uuid, actor uuid, cmd jsonb) returns text language sql as $f$
  select format('select public.learning_action(%L,%L,%L::jsonb)', org, actor, cmd::text)
$f$;

do $$
declare
  org uuid := 'c1000000-0000-4000-8000-000000000001';
  ops uuid := 'd1000000-0000-4000-8000-000000000001';
  sales uuid := 'd1000000-0000-4000-8000-000000000002';
  uM uuid := 'a1000000-0000-4000-8000-000000000001';
  uR uuid := 'a1000000-0000-4000-8000-000000000002';
  uP uuid := 'a1000000-0000-4000-8000-000000000003';
  uH uuid := 'a1000000-0000-4000-8000-000000000004';
  eM uuid := 'e1000000-0000-4000-8000-000000000001';
  eR uuid := 'e1000000-0000-4000-8000-000000000002';
  eP uuid := 'e1000000-0000-4000-8000-000000000003';
  today date := (now() at time zone 'Asia/Kuala_Lumpur')::date;
  draft jsonb; res jsonb; dH jsonb; dR jsonb; dP jsonb; dM jsonb;
  course uuid; mandatory uuid; l1 uuid; l2 uuid; n int;
begin
  insert into public.organizations(id,name,slug,product_tier) values(org,'Learning Co','learning-co','professional');
  insert into public.departments(id,organization_id,name) values (ops,org,'Operations'),(sales,org,'Sales');
  insert into public.employees(id,organization_id,employee_number,full_name,email,join_date,manager_employee_id,department_id,status)
    values (eM,org,'1','Maya Manager','lm@example.test',current_date,null,null,'active'),
           (eR,org,'2','Rosa Report','lr@example.test',current_date,eM,ops,'active'),
           (eP,org,'3','Peter Peer','lp@example.test',current_date,null,sales,'active');
  insert into auth.users(id,email) values
    (uM,'lm@example.test'),(uR,'lr@example.test'),(uP,'lp@example.test'),(uH,'lh@example.test');
  insert into public.organization_memberships(organization_id,user_id,employee_id,roles) values
    (org,uM,eM,array['employee','manager']),(org,uR,eR,array['employee']),
    (org,uP,eP,array['employee']),(org,uH,null,array['hr_administrator']);

  -- Only HR can create courses, and publishing needs a lesson.
  draft := jsonb_build_object('title','PDPA awareness','description','Handle personal data safely.',
    'category','Compliance','duration','45 min','mandatory',false,'status','published','lessons','[]'::jsonb);
  perform pg_temp.expect_fail(pg_temp.act(org,uH,jsonb_build_object('type','save','course',draft)),
    'Add a lesson before publishing');
  perform pg_temp.expect_fail(pg_temp.act(org,uR,jsonb_build_object('type','save','course',draft)),'HR only');
  draft := draft || jsonb_build_object('status','draft','lessons',jsonb_build_array(
    jsonb_build_object('title','What counts as personal data','body','Names and IC numbers.'),
    jsonb_build_object('title','Handling requests','body','Check identity first.',
      'resourceUrl','https://example.test/pdpa',
      'questions',jsonb_build_array(jsonb_build_object('prompt','What do you check first?',
        'options',jsonb_build_array('File size','Identity'),'answer',1)))));
  perform pg_temp.expect_fail(pg_temp.act(org,uH,jsonb_build_object('type','save','course',
    draft || jsonb_build_object('lessons',jsonb_build_array(jsonb_build_object('title','Bad',
      'questions',jsonb_build_array(jsonb_build_object('prompt','Q','options',jsonb_build_array('A','B'),'answer',2))))))),
    'Invalid lesson');
  res := public.learning_action(org,uH,jsonb_build_object('type','save','course',draft));
  course := (res->>'id')::uuid;

  -- Drafts stay hidden from employees.
  dR := public.learning_data(org,uR,'employee');
  if jsonb_array_length(dR->'catalogue')<>0 then raise exception 'Draft visible in catalogue'; end if;
  perform pg_temp.expect_fail(pg_temp.act(org,uR,jsonb_build_object('type','enrol','courseId',course)),'Course unavailable');

  -- HR sees answers; publishing keeps lesson ids so progress survives edits.
  dH := public.learning_data(org,uH,'hr');
  if dH->'courses'->0->'lessons'->1->'questions'->0->>'answer'<>'1' then raise exception 'HR answer missing'; end if;
  l1 := (dH->'courses'->0->'lessons'->0->>'id')::uuid;
  l2 := (dH->'courses'->0->'lessons'->1->>'id')::uuid;
  draft := jsonb_set(jsonb_set(draft || jsonb_build_object('id',course,'status','published'),
    '{lessons,0,id}',to_jsonb(l1::text)),'{lessons,1,id}',to_jsonb(l2::text));
  perform public.learning_action(org,uH,jsonb_build_object('type','save','course',draft));
  if (select count(*) from public.course_lessons where course_id=course)<>2 then raise exception 'Lessons duplicated'; end if;

  -- Employees can self-enrol, never see answers and must go in order.
  dR := public.learning_data(org,uR,'employee');
  if jsonb_array_length(dR->'catalogue')<>1 then raise exception 'Published course missing from catalogue'; end if;
  perform public.learning_action(org,uR,jsonb_build_object('type','enrol','courseId',course));
  dR := public.learning_data(org,uR,'employee');
  if jsonb_array_length(dR->'catalogue')<>0 or jsonb_array_length(dR->'courses')<>1 then raise exception 'Enrolment not shown'; end if;
  if dR::text like '%"answer"%' then raise exception 'Quiz answer leaked to employee'; end if;
  perform pg_temp.expect_fail(pg_temp.act(org,uR,jsonb_build_object('type','complete','lessonId',l2,
    'answers',jsonb_build_array(1))),'Finish earlier lessons first');
  res := public.learning_action(org,uR,jsonb_build_object('type','complete','lessonId',l1,'answers','[]'::jsonb));
  if (res->>'courseComplete')::boolean then raise exception 'Course complete too early'; end if;
  res := public.learning_action(org,uR,jsonb_build_object('type','check','lessonId',l2,'answers',jsonb_build_array(0)));
  if (res->>'passed')::boolean or res ? 'answer' then raise exception 'Wrong answer passed: %',res; end if;
  perform pg_temp.expect_fail(pg_temp.act(org,uR,jsonb_build_object('type','complete','lessonId',l2,
    'answers',jsonb_build_array(0))),'Knowledge check not passed');
  perform pg_temp.expect_fail(pg_temp.act(org,uR,jsonb_build_object('type','check','lessonId',l2,
    'answers','[]'::jsonb)),'Answer every question');
  res := public.learning_action(org,uR,jsonb_build_object('type','complete','lessonId',l2,'answers',jsonb_build_array(1)));
  if not (res->>'courseComplete')::boolean then raise exception 'Course not complete'; end if;
  dR := public.learning_data(org,uR,'employee');
  if dR->'courses'->0->>'completedOn'<>today::text then raise exception 'Completion date missing'; end if;

  -- Peers cannot act on courses they are not enrolled in.
  perform pg_temp.expect_fail(pg_temp.act(org,uP,jsonb_build_object('type','complete','lessonId',l1,
    'answers','[]'::jsonb)),'Lesson unavailable');

  -- Department assignment reaches only that department and notifies once per person.
  draft := jsonb_build_object('title','Workplace safety','description','','category','Safety','duration','',
    'mandatory',true,'status','published','lessons',jsonb_build_array(jsonb_build_object('title','Exits','body','')));
  mandatory := (public.learning_action(org,uH,jsonb_build_object('type','save','course',draft))->>'id')::uuid;
  perform pg_temp.expect_fail(pg_temp.act(org,uH,jsonb_build_object('type','assign','courseId',mandatory,
    'audience','all','dueOn',(today-1)::text,'notify',true)),'Due date is in the past');
  res := public.learning_action(org,uH,jsonb_build_object('type','assign','courseId',mandatory,
    'audience','department','departmentId',ops,'dueOn',(today+7)::text,'notify',true));
  if (res->>'count')::int<>1 then raise exception 'Department assignment count: %',res; end if;
  select count(*) into n from public.notification_outbox where template='learning.assigned' and recipient_user_id=uR;
  if n<>1 then raise exception 'Assignment notification: %',n; end if;
  if exists(select 1 from public.course_enrolments where course_id=mandatory and employee_id=eP) then
    raise exception 'Assignment leaked to another department';
  end if;
  res := public.learning_action(org,uH,jsonb_build_object('type','assign','courseId',mandatory,
    'audience','people','employeeIds',jsonb_build_array(eP),'dueOn',(today+3)::text,'notify',false));
  if (res->>'count')::int<>1 then raise exception 'People assignment count'; end if;
  if exists(select 1 from public.notification_outbox where template='learning.assigned' and recipient_user_id=uP) then
    raise exception 'Notified despite notify=false';
  end if;

  -- Managers see and remind only direct reports, once per day.
  dM := public.learning_data(org,uM,'manager');
  if (dM->>'members')::int<>1 or dM::text like '%Peter Peer%' then raise exception 'Manager sees non-reports'; end if;
  perform public.learning_action(org,uM,jsonb_build_object('type','remind','employeeId',eR,'courseId',mandatory));
  perform pg_temp.expect_fail(pg_temp.act(org,uM,jsonb_build_object('type','remind','employeeId',eR,
    'courseId',mandatory)),'Already reminded today');
  perform pg_temp.expect_fail(pg_temp.act(org,uM,jsonb_build_object('type','remind','employeeId',eP,
    'courseId',mandatory)),'Reminder unavailable');
  perform pg_temp.expect_fail(pg_temp.act(org,uM,jsonb_build_object('type','remind','employeeId',eR,
    'courseId',course)),'Reminder unavailable');
  perform pg_temp.expect_fail(pg_temp.act(org,uR,jsonb_build_object('type','remind','employeeId',eR,
    'courseId',mandatory)),'Manager only');
  select count(*) into n from public.notification_outbox where template='learning.reminder' and recipient_user_id=uR;
  if n<>1 then raise exception 'Reminder notification: %',n; end if;

  -- Peers see only their own progress.
  dP := public.learning_data(org,uP,'employee');
  if dP::text like '%Rosa%' or jsonb_array_length(dP->'courses')<>1 then raise exception 'Peer data leak'; end if;
  perform pg_temp.expect_fail(format('select public.learning_data(%L,%L,%L)',org,uP,'manager'),'Learning unavailable');
  perform pg_temp.expect_fail(format('select public.learning_data(%L,%L,%L)',org,uR,'hr'),'Learning unavailable');

  -- HR completion covers mandatory published courses by department.
  dH := public.learning_data(org,uH,'hr');
  if jsonb_array_length(dH->'completion')<>2 or jsonb_array_length(dH->'assignments')<>2 then
    raise exception 'HR reporting: %',dH->'completion';
  end if;

  -- Removing a lesson deletes it; archived courses leave the catalogue.
  draft := jsonb_set(draft || jsonb_build_object('id',course,'title','PDPA awareness','category','Compliance',
    'mandatory',false,'status','archived'),'{lessons}',jsonb_build_array(jsonb_build_object('id',l2,'title','Handling requests',
    'questions',jsonb_build_array(jsonb_build_object('prompt','What do you check first?',
      'options',jsonb_build_array('File size','Identity'),'answer',1)))));
  perform public.learning_action(org,uH,jsonb_build_object('type','save','course',draft));
  if exists(select 1 from public.course_lessons where id=l1) then raise exception 'Removed lesson kept'; end if;
  dP := public.learning_data(org,uP,'employee');
  if dP::text like '%PDPA%' then raise exception 'Archived course in catalogue'; end if;
end $$;

-- Clients cannot reach learning tables directly.
set local role authenticated;
select pg_temp.expect_fail('select * from public.courses', 'permission denied');
select pg_temp.expect_fail('select * from public.course_lesson_questions', 'permission denied');
select pg_temp.expect_fail('select public.learning_data(gen_random_uuid(),gen_random_uuid(),''hr'')', 'permission denied');
reset role;

select pass('learning rules hold');
select * from finish();
rollback;
