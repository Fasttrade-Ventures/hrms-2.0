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

do $$
declare
  org uuid := 'c0000000-0000-4000-8000-000000000001';
  uM uuid := 'a0000000-0000-4000-8000-000000000001';
  uR uuid := 'a0000000-0000-4000-8000-000000000002';
  uP uuid := 'a0000000-0000-4000-8000-000000000003';
  uH uuid := 'a0000000-0000-4000-8000-000000000004';
  eM uuid := 'e0000000-0000-4000-8000-000000000001';
  eR uuid := 'e0000000-0000-4000-8000-000000000002';
  eP uuid := 'e0000000-0000-4000-8000-000000000003';
  today date := (now() at time zone 'Asia/Kuala_Lumpur')::date;
  dM jsonb; dR jsonb; dP jsonb; dH jsonb;
  cmd jsonb; cycle uuid; task uuid; n int; r int;
begin
  insert into public.organizations(id,name,slug,product_tier)
    values(org,'Check-in Co','checkin-co','professional');
  insert into public.employees(id,organization_id,employee_number,full_name,email,join_date,manager_employee_id,status)
    values (eM,org,'1','Maya Manager','m@example.test',current_date,null,'active'),
           (eR,org,'2','Rosa Report','r@example.test',current_date,eM,'active'),
           (eP,org,'3','Peter Peer','p@example.test',current_date,null,'active');
  insert into auth.users(id,email) values
    (uM,'m@example.test'),(uR,'r@example.test'),(uP,'p@example.test'),(uH,'h@example.test');
  insert into public.organization_memberships(organization_id,user_id,employee_id,roles) values
    (org,uM,eM,array['employee','manager']),(org,uR,eR,array['employee']),
    (org,uP,eP,array['employee']),(org,uH,null,array['hr_administrator']);

  -- Reminder window opens on the due date; repeated cron runs queue nothing new.
  r := public.performance_cycle_reminders();
  select count(*) into n from public.notification_outbox where recipient_user_id=uR and template='checkin.reminder';
  if n<>1 then raise exception 'Automatic reminder not queued once: %', n; end if;
  if public.performance_cycle_reminders()<>0 then raise exception 'Reminder duplicated'; end if;

  dR := public.performance_cycle_data(org,uR,'employee');
  if dR->'members'->0->>'due' <> today::text then raise exception 'Employee due date'; end if;
  if coalesce(jsonb_typeof(dR->'members'->0->'current'),'null')<>'null' then raise exception 'Unexpected open entry'; end if;

  -- Manual reminder is allowed once per day and only for an open form.
  perform public.performance_cycle_action(org,uM,jsonb_build_object('type','remind','employeeId',eR));
  perform pg_temp.expect_fail(format('select public.performance_cycle_action(%L,%L,%L::jsonb)',org,uM,
    jsonb_build_object('type','remind','employeeId',eR)::text),'Already reminded today');

  -- Employee saves a private draft.
  cmd := jsonb_build_object('type','save','submit',false,'start',dR->'members'->0->>'start',
    'due',dR->'members'->0->>'due','questions',dR->'settings'->'questions',
    'answers',jsonb_build_array('Private draft answer','Blocker','Next'),
    'mood','Good','workload','Balanced','support',false);
  perform public.performance_cycle_action(org,uR,cmd);
  select count(*) into n from public.performance_cycles where employee_id=eR and status='draft';
  if n<>1 then raise exception 'Draft not saved'; end if;

  dM := public.performance_cycle_data(org,uM,'manager');
  if position('Private draft answer' in dM::text)>0 then raise exception 'Draft leaked to manager'; end if;
  if coalesce(jsonb_typeof(dM->'members'->0->'current'),'null')<>'null' then raise exception 'Draft shown as current'; end if;

  -- Submission notifies the manager and reveals answers to them.
  cmd := jsonb_set(cmd,'{submit}','true') || jsonb_build_object('answers',jsonb_build_array('Shipped the roster','Blocker','Next'));
  perform public.performance_cycle_action(org,uR,cmd);
  select id into cycle from public.performance_cycles where employee_id=eR and status='submitted';
  if cycle is null then raise exception 'Submission not stored'; end if;
  select count(*) into n from public.notification_outbox where recipient_user_id=uM and template='checkin.submitted';
  if n<>1 then raise exception 'Manager not notified on submit'; end if;
  dM := public.performance_cycle_data(org,uM,'manager');
  if position('Shipped the roster' in dM::text)=0 then raise exception 'Manager cannot see submission'; end if;

  -- Manager adds a shared action item; only its owner can tick it off.
  perform public.performance_cycle_action(org,uM,jsonb_build_object('type','addTask','id',cycle,
    'text','Share the checklist','ownerId',eR,'due',(today+7)::text));
  select count(*) into n from public.notification_outbox where recipient_user_id=uR and template='checkin.task';
  if n<>1 then raise exception 'Task owner not notified'; end if;
  select id into task from public.performance_cycle_tasks where cycle_id=cycle;
  perform public.performance_cycle_action(org,uR,jsonb_build_object('type','toggleTask','id',task,'done',true));
  if not (select done from public.performance_cycle_tasks where id=task) then raise exception 'Owner could not complete task'; end if;
  perform pg_temp.expect_fail(format('select public.performance_cycle_action(%L,%L,%L::jsonb)',org,uM,
    jsonb_build_object('type','toggleTask','id',task,'done',false)::text),'Task unavailable');

  -- A peer without a reporting line cannot review; an unfinished review is private.
  perform pg_temp.expect_fail(format('select public.performance_cycle_action(%L,%L,%L::jsonb)',org,uP,
    jsonb_build_object('type','review','id',cycle,'feedback','x','complete',false)::text),'Check-in action unavailable');
  perform public.performance_cycle_action(org,uM,jsonb_build_object('type','review','id',cycle,
    'feedback','Private note for review','complete',false));
  dR := public.performance_cycle_data(org,uR,'employee');
  if position('Private note for review' in dR::text)>0 then raise exception 'Unshared feedback leaked'; end if;

  -- Completing the review shares feedback and schedules the next cycle from today.
  perform public.performance_cycle_action(org,uM,jsonb_build_object('type','review','id',cycle,
    'feedback','Great progress on handovers.','complete',true));
  select count(*) into n from public.notification_outbox where recipient_user_id=uR and template='checkin.completed';
  if n<>1 then raise exception 'Completion not notified'; end if;
  dR := public.performance_cycle_data(org,uR,'employee');
  if position('Great progress on handovers.' in dR::text)=0 then raise exception 'Feedback not shared'; end if;
  if dR->'members'->0->>'due' <> (today+14)::text then raise exception 'Next fortnightly due date'; end if;
  perform pg_temp.expect_fail(format('select public.performance_cycle_action(%L,%L,%L::jsonb)',org,uM,
    jsonb_build_object('type','review','id',cycle,'feedback','again','complete',true)::text),'Check-in unavailable');
  perform pg_temp.expect_fail(format('select public.performance_cycle_action(%L,%L,%L::jsonb)',org,uR,
    jsonb_build_object('type','save','submit',false,'start',today::text,'due',(today+14)::text,
      'questions',dR->'settings'->'questions','answers',jsonb_build_array('a','b','c'),'mood','Okay',
      'workload','Light','support',false)::text),'Check-in is not open');

  -- Legacy notes stay readable only by the employee and their manager.
  insert into public.performance_checkins(organization_id,employee_id,author_employee_id,body,met_on)
    values(org,eR,eM,'Legacy note text',today-30);
  dR := public.performance_cycle_data(org,uR,'employee');
  dM := public.performance_cycle_data(org,uM,'manager');
  dP := public.performance_cycle_data(org,uP,'employee');
  if position('Legacy note text' in dR::text)=0 or position('Legacy note text' in dM::text)=0 then
    raise exception 'Legacy note not visible to participants'; end if;
  if position('Legacy note text' in dP::text)>0 or jsonb_array_length(dP->'members'->0->'history')<>0 then
    raise exception 'Legacy note leaked to peer'; end if;
  set role authenticated;
  perform set_config('request.jwt.claim.sub',uP::text,true);
  select count(*) into n from public.performance_checkins;
  if n<>0 then raise exception 'RLS leaked legacy note to peer'; end if;
  perform set_config('request.jwt.claim.sub',uR::text,true);
  select count(*) into n from public.performance_checkins;
  if n<>1 then raise exception 'Employee cannot read own legacy note'; end if;
  reset role;

  -- Only HR changes schedules. Changes apply to the next cycle.
  cmd := jsonb_build_object('type','settings','settings',jsonb_build_object('enabled',true,'frequency','weekly',
    'reminderDays',1,'questions',jsonb_build_array('What went well?','What needs attention?','What is next?')));
  perform pg_temp.expect_fail(format('select public.performance_cycle_action(%L,%L,%L::jsonb)',org,uR,cmd::text),'HR only');
  perform public.performance_cycle_action(org,uH,cmd);
  perform pg_temp.expect_fail(format('select public.performance_cycle_action(%L,%L,%L::jsonb)',org,uH,
    jsonb_set(cmd,'{settings,frequency}','"daily"')::text),'Invalid check-in settings');
  dR := public.performance_cycle_data(org,uR,'employee');
  if dR->'members'->0->>'due' <> (today+7)::text then raise exception 'Weekly setting not applied to next cycle'; end if;

  -- HR sees completion totals only, never individual content.
  dH := public.performance_cycle_data(org,uH,'hr');
  if jsonb_array_length(dH->'members')<>0 then raise exception 'HR received individual members'; end if;
  if position('Great progress' in dH::text)>0 or position('Shipped the roster' in dH::text)>0
    or position('Legacy note text' in dH::text)>0 then raise exception 'HR saw check-in content'; end if;
  if jsonb_array_length(dH->'departments')<>1 then raise exception 'HR department totals missing'; end if;
end $$;

select pass('Check-in privacy, submission, review, tasks, reminders, legacy notes, HR aggregates');
select * from finish();
rollback;
