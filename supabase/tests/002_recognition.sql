begin;
select plan(1);
do $$
declare
  org uuid:=gen_random_uuid();
  other_org uuid:=gen_random_uuid();
  users uuid[]:=array(select gen_random_uuid() from generate_series(1,5));
  people uuid[]:=array(select gen_random_uuid() from generate_series(1,5));
  badge uuid;
  post uuid;
  item jsonb;
begin
  insert into public.organizations(id,name,slug) values(org,'Recognition',org::text),(other_org,'Other',other_org::text);
  for i in 1..5 loop
    insert into auth.users(id,email) values(users[i],users[i]||'@example.test');
    insert into public.employees(id,organization_id,employee_number,full_name,email,join_date,manager_employee_id)
      values(people[i],case when i=5 then other_org else org end,i::text,'Person '||i,users[i]||'@example.test',current_date,
        case when i=2 then people[1] end);
    insert into public.organization_memberships(organization_id,user_id,employee_id,roles)
      values(case when i=5 then other_org else org end,users[i],people[i],
        case when i=1 then array['manager'] when i=4 then array['hr_administrator'] else array['employee'] end);
  end loop;
  select id into badge from public.recognition_badges where organization_id=org and name='Team player';
  if badge is null then raise exception 'Missing default badges'; end if;
  insert into public.recognitions(organization_id,from_employee_id,to_employee_id,kind,body)
    values(org,people[3],people[2],'peer','Legacy');
  set local role service_role;
  perform public.send_recognition(org,users[1],people[2:3],badge,'Private',false);
  perform public.send_recognition(org,users[1],people[2:3],badge,'Shared',true);
  begin
    perform public.send_recognition(org,users[1],array[people[2],people[5]],badge,'Wrong organisation',false);
    raise exception using errcode='P0002',message='Mixed organisation send accepted';
  exception when raise_exception then null;
  end;
  if (select count(*) from public.notification_outbox where organization_id=org and template='recognition.received')<>4
    or exists(select 1 from public.recognitions where organization_id=org and body='Wrong organisation')
    then raise exception 'Incorrect delivery count'; end if;
  select id into strict post from public.recognitions where organization_id=org and is_public;
  perform public.act_on_recognition(org,users[2],post,'like');
  perform public.act_on_recognition(org,users[2],post,'like');
  perform public.act_on_recognition(org,users[2],post,'report','Spam');
  set local role authenticated;
  perform set_config('request.jwt.claim.sub',users[2]::text,true);
  if (select count(*) from public.recognition_feed(org,'received'))<>3 then raise exception 'Recipient history'; end if;
  select * into strict item from public.recognition_feed(org,'wall');
  if item->>'likes'<>'1' or jsonb_array_length(item->'recipients')<>2 or item->>'manager'<>'true'
    then raise exception 'Group post, manager or like count'; end if;
  perform set_config('request.jwt.claim.sub',users[3]::text,true);
  select * into strict item from public.recognition_feed(org,'received') f where f->>'body'='Private';
  if item->>'manager'<>'false' or jsonb_array_length(item->'recipients')<>1 or
    exists(select 1 from public.recognition_reports where post_id=post) then raise exception 'Private recipient isolation'; end if;
  perform set_config('request.jwt.claim.sub',users[1]::text,true);
  if (select count(*) from public.recognition_feed(org,'team'))<>2 or
    public.recognition_summary(org,'manager')->>'sent'<>'3' then raise exception 'Manager history'; end if;
  perform set_config('request.jwt.claim.sub',users[5]::text,true);
  if exists(select 1 from public.recognitions where organization_id=org) then raise exception 'Organisation isolation'; end if;
  perform set_config('request.jwt.claim.sub',users[4]::text,true);
  if (select count(*) from public.recognitions where organization_id=org)<>1 or
    (select count(*) from public.recognition_feed(org,'reports'))<>1 then raise exception 'HR visibility'; end if;
  set local role service_role;
  update public.recognition_settings set wall_enabled=false where organization_id=org;
  set local role authenticated;
  perform set_config('request.jwt.claim.sub',users[2]::text,true);
  if (select count(*) from public.recognition_feed(org,'received'))<>2 or
    exists(select 1 from public.recognition_feed(org,'wall')) then raise exception 'Wall not hidden'; end if;
  set local role service_role;
  perform public.act_on_recognition(org,users[4],post,'remove');
  update public.recognition_settings set wall_enabled=true where organization_id=org;
  set local role authenticated;
  if exists(select 1 from public.recognitions where id=post) then raise exception 'Removed post still visible'; end if;
  reset role;
end $$;
select pass('Recognition delivery, notification, visibility, reactions and moderation');
select * from finish();
rollback;
