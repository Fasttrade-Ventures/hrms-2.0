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

create function pg_temp.save(org uuid, actor uuid, f jsonb) returns text language sql as $f$
  select format('select public.form_save(%L,%L,%L::jsonb)', org, actor, f::text)
$f$;

do $$
declare
  org uuid := 'c2000000-0000-4000-8000-000000000001';
  other uuid := 'c2000000-0000-4000-8000-000000000002';
  ops uuid := 'd2000000-0000-4000-8000-000000000001';
  uH uuid := 'a2000000-0000-4000-8000-000000000001';
  eM uuid := 'e2000000-0000-4000-8000-000000000001';
  eR uuid := 'e2000000-0000-4000-8000-000000000002';
  eP uuid := 'e2000000-0000-4000-8000-000000000003';
  form uuid; f1 uuid; f2 uuid; sub uuid; sub2 uuid; req uuid; step uuid; n int; keys text;
  draft jsonb;
begin
  insert into public.organizations(id,name,slug,product_tier) values
    (org,'Forms Co','forms-co','professional'),(other,'Other Co','other-co','professional');
  insert into public.departments(id,organization_id,name) values (ops,org,'Operations');
  insert into public.employees(id,organization_id,employee_number,full_name,email,join_date,manager_employee_id,department_id,status)
    values (eM,org,'1','Maya Manager','fm@example.test',current_date,null,null,'active'),
           (eR,org,'2','Rosa Report','fr@example.test',current_date,eM,ops,'active'),
           (eP,org,'3','Peter Peer','fp@example.test',current_date,null,null,'active');
  insert into auth.users(id,email) values (uH,'fh@example.test');

  -- New forms start as drafts with questions in order.
  draft := jsonb_build_object('name','Equipment request','description','Laptops and monitors.',
    'approvalMode','approval','departmentIds',jsonb_build_array(ops),'fields',jsonb_build_array(
      jsonb_build_object('key','item','label','Item needed','fieldType','select','required',true,
        'options',jsonb_build_array('Laptop','Monitor')),
      jsonb_build_object('key','reason','label','Reason','fieldType','long','required',true,'help','Why?')));
  form := public.form_save(org, uH, draft);
  if (select status from public.form_definitions where id = form) <> 'draft' then raise exception 'new form not draft'; end if;
  if (select department_ids from public.form_definitions where id = form) <> array[ops] then raise exception 'departments lost'; end if;
  select string_agg(key, ',' order by sort_order) into keys from public.form_fields where form_id = form;
  if keys <> 'item,reason' then raise exception 'field order %', keys; end if;
  select id into f1 from public.form_fields where form_id = form and key = 'item';
  select id into f2 from public.form_fields where form_id = form and key = 'reason';

  -- Choice questions need options, and another organisation cannot edit the form.
  perform pg_temp.expect_fail(pg_temp.save(org,uH,jsonb_build_object('name','Bad','approvalMode','record',
    'departmentIds','[]'::jsonb,'fields',jsonb_build_array(jsonb_build_object('key','q','label','Q',
    'fieldType','select','options',jsonb_build_array('Only one'))))),'form_fields_choice_options');
  perform pg_temp.expect_fail(pg_temp.save(other,uH,jsonb_build_object('id',form,'name','Hijack',
    'approvalMode','record','departmentIds','[]'::jsonb,'fields','[]'::jsonb)),'Form unavailable');

  -- Before anyone answers: reorder, drop a question and reuse its key, change a type.
  form := public.form_save(org, uH, jsonb_build_object('id',form,'name','Equipment request',
    'approvalMode','approval','departmentIds','[]'::jsonb,'fields',jsonb_build_array(
      jsonb_build_object('id',f2,'label','Reason','fieldType','text','required',true),
      jsonb_build_object('key','item','label','Item','fieldType','text','required',false))));
  select string_agg(key || ':' || field_type, ',' order by sort_order) into keys from public.form_fields where form_id = form;
  if keys <> 'reason:text,item:text' then raise exception 'unanswered edit %', keys; end if;
  select id into f1 from public.form_fields where form_id = form and key = 'item';

  -- Once answered, questions keep their type and cannot be removed, but can be renamed and added.
  insert into public.form_submissions(organization_id,form_id,employee_id,values,status)
    values (org,form,eR,'{"reason":"Broken screen"}','draft') returning id into sub;
  perform pg_temp.expect_fail(pg_temp.save(org,uH,jsonb_build_object('id',form,'name','Equipment request',
    'approvalMode','approval','departmentIds','[]'::jsonb,'fields',jsonb_build_array(
      jsonb_build_object('id',f2,'label','Reason','fieldType','text')))),'Answered questions cannot be removed');
  perform pg_temp.expect_fail(pg_temp.save(org,uH,jsonb_build_object('id',form,'name','Equipment request',
    'approvalMode','approval','departmentIds','[]'::jsonb,'fields',jsonb_build_array(
      jsonb_build_object('id',f2,'label','Reason','fieldType','long'),
      jsonb_build_object('id',f1,'label','Item','fieldType','text')))),'Answered questions keep their type');
  perform public.form_save(org, uH, jsonb_build_object('id',form,'name','Equipment request',
    'approvalMode','approval','departmentIds','[]'::jsonb,'fields',jsonb_build_array(
      jsonb_build_object('id',f2,'label','Why do you need it?','fieldType','text','required',true),
      jsonb_build_object('id',f1,'label','Item','fieldType','text'),
      jsonb_build_object('key','quote','label','Quotation','fieldType','file'))));
  if (select label from public.form_fields where id = f2) <> 'Why do you need it?' then raise exception 'rename lost'; end if;
  if (select count(*) from public.form_fields where form_id = form) <> 3 then raise exception 'add lost'; end if;

  -- Approval decisions flow back to the submission.
  insert into public.approval_requests(organization_id,request_type,requester_employee_id,status,payload)
    values (org,'custom_form',eR,'pending',jsonb_build_object('sourceTable','form_submissions','sourceId',sub))
    returning id into req;
  insert into public.approval_steps(approval_request_id,organization_id,step_order,approver_employee_id,status)
    values (req,org,1,eM,'pending') returning id into step;
  update public.form_submissions set approval_request_id = req, status = 'pending' where id = sub;
  update public.approval_requests set status = 'approved' where id = req;
  if (select status from public.form_submissions where id = sub) <> 'approved' then raise exception 'approval not synced'; end if;

  -- Withdraw: only the owner, only while pending, and the approval is cancelled with it.
  insert into public.form_submissions(organization_id,form_id,employee_id,values,status)
    values (org,form,eR,'{}','draft') returning id into sub2;
  insert into public.approval_requests(organization_id,request_type,requester_employee_id,status,payload)
    values (org,'custom_form',eR,'pending',jsonb_build_object('sourceTable','form_submissions','sourceId',sub2))
    returning id into req;
  insert into public.approval_steps(approval_request_id,organization_id,step_order,approver_employee_id,status)
    values (req,org,1,eM,'pending'),(req,org,2,eP,'draft');
  update public.form_submissions set approval_request_id = req, status = 'pending' where id = sub2;
  perform pg_temp.expect_fail(format('select public.form_withdraw(%L,%L,%L)',org,eP,sub2),'Submission unavailable');
  perform pg_temp.expect_fail(format('select public.form_withdraw(%L,%L,%L)',org,eR,sub),'Only pending');
  perform public.form_withdraw(org, eR, sub2);
  if (select status from public.form_submissions where id = sub2) <> 'cancelled' then raise exception 'withdraw status'; end if;
  if (select status from public.approval_requests where id = req) <> 'cancelled' then raise exception 'request not cancelled'; end if;
  select count(*) into n from public.approval_steps where approval_request_id = req and status <> 'cancelled';
  if n <> 0 then raise exception 'steps left open'; end if;
  perform pg_temp.expect_fail(format('select public.form_withdraw(%L,%L,%L)',org,eR,sub2),'Only pending');
end $$;

-- Signed-in clients have no direct access.
set local role authenticated;
select pg_temp.expect_fail('select count(*) from public.form_submissions', 'permission denied');
select pg_temp.expect_fail('select count(*) from public.form_definitions', 'permission denied');
select pg_temp.expect_fail('select count(*) from public.form_submission_files', 'permission denied');
select pg_temp.expect_fail($q$select public.form_withdraw(gen_random_uuid(),gen_random_uuid(),gen_random_uuid())$q$, 'permission denied');
reset role;

select pass('custom forms rules');
select * from finish();
rollback;
