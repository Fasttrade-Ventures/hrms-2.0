-- Existing notes stay one-to-one. A wall post has one shared body, reaction
-- count and moderation record, with a separate list of recipients.
create table public.recognition_settings (
  organization_id uuid primary key references public.organizations on delete cascade,
  wall_enabled boolean not null default true
);
create table public.recognition_badges (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 38),
  icon text not null check (icon in ('Handshake','Star','Lightbulb','Rocket','HandHeart','Goal','Crown','Headset')),
  position bigint generated always as identity,
  unique (organization_id,id)
);
create unique index recognition_badges_name on public.recognition_badges(organization_id,lower(btrim(name)));

alter table public.recognitions
  alter column to_employee_id drop not null,
  add column is_public boolean not null default false,
  add column removed_at timestamptz,
  add column badge_id uuid,
  add foreign key (organization_id,badge_id) references public.recognition_badges(organization_id,id),
  add check (is_public = (to_employee_id is null)),
  add check (is_public or removed_at is null);
create index recognition_sent on public.recognitions(organization_id,from_employee_id,created_at desc);
create index recognition_wall on public.recognitions(organization_id,created_at desc) where is_public and removed_at is null;
create index recognition_badge on public.recognitions(organization_id,badge_id);

create table public.recognition_recipients (
  post_id uuid not null references public.recognitions on delete cascade,
  employee_id uuid not null references public.employees on delete cascade,
  kind text not null check(kind in ('manager','peer')),
  primary key(post_id,employee_id)
);
create index recognition_for_employee on public.recognition_recipients(employee_id,post_id);
create table public.recognition_reactions (
  post_id uuid not null references public.recognitions on delete cascade,
  employee_id uuid not null references public.employees on delete cascade,
  primary key(post_id,employee_id)
);
create index recognition_liked_by on public.recognition_reactions(employee_id);
create table public.recognition_reports (
  post_id uuid not null references public.recognitions on delete cascade,
  employee_id uuid not null references public.employees on delete cascade,
  reason text not null check(reason in ('Sensitive information','Inappropriate language','Spam')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references auth.users on delete set null,
  primary key(post_id,employee_id)
);
create index recognition_reported_by on public.recognition_reports(employee_id);
create index recognition_open_reports on public.recognition_reports(post_id) where resolved_at is null;

alter table public.recognition_settings enable row level security;
alter table public.recognition_badges enable row level security;
alter table public.recognition_recipients enable row level security;
alter table public.recognition_reactions enable row level security;
alter table public.recognition_reports enable row level security;
drop policy recognitions_org on public.recognitions;
revoke all on public.recognitions, public.recognition_settings, public.recognition_badges,
  public.recognition_recipients, public.recognition_reactions, public.recognition_reports
  from public,anon,authenticated;
grant select on public.recognitions, public.recognition_settings, public.recognition_badges,
  public.recognition_recipients, public.recognition_reactions, public.recognition_reports to authenticated;
grant all on public.recognitions, public.recognition_settings, public.recognition_badges,
  public.recognition_recipients, public.recognition_reactions, public.recognition_reports to service_role;

create policy recognition_settings_read on public.recognition_settings for select to authenticated
  using (organization_id in (select public.current_user_org_ids()));
create policy recognition_badges_read on public.recognition_badges for select to authenticated
  using (organization_id in (select public.current_user_org_ids()));

-- No manager or HR override for private notes, including pre-migration rows.
create policy recognition_read on public.recognitions for select to authenticated using (
  removed_at is null and exists (
    select 1 from public.organization_memberships m
    left join public.employees e on e.id=m.employee_id and e.organization_id=m.organization_id and e.status='active'
    where m.user_id=(select auth.uid()) and m.organization_id=recognitions.organization_id
      and (
        (not is_public and e.id in (from_employee_id,to_employee_id))
        or (is_public and (
          (e.id is not null and m.organization_id in
            (select organization_id from public.recognition_settings where wall_enabled))
          or m.roles && array['hr_administrator','organization_owner']
        ))
      )
  )
);
create policy recognition_recipient_read on public.recognition_recipients for select to authenticated
  using (exists (select 1 from public.recognitions r where r.id=post_id and r.is_public));
create policy recognition_reaction_read on public.recognition_reactions for select to authenticated
  using (exists (select 1 from public.recognitions r where r.id=post_id and r.is_public));
create policy recognition_report_read on public.recognition_reports for select to authenticated
  using (exists (
    select 1 from public.recognitions r join public.organization_memberships m on m.organization_id=r.organization_id
    where r.id=post_id and r.is_public and m.user_id=(select auth.uid())
      and (m.employee_id=recognition_reports.employee_id or m.roles && array['hr_administrator','organization_owner'])
  ));

-- Seed settings for both existing companies and companies created later.
create function public.init_recognition() returns trigger language plpgsql security invoker set search_path='' as $$
begin
  if tg_table_name='organizations' then
    insert into public.recognition_settings(organization_id) values(new.id);
  else
    insert into public.recognition_badges(organization_id,name,icon) values
      (new.organization_id,'Team player','Handshake'),
      (new.organization_id,'Outstanding performance','Star'),
      (new.organization_id,'Innovation','Lightbulb'),
      (new.organization_id,'Going above & beyond','Rocket'),
      (new.organization_id,'Helping hand','HandHeart'),
      (new.organization_id,'Goal achiever','Goal'),
      (new.organization_id,'Leadership','Crown'),
      (new.organization_id,'Customer champion','Headset');
  end if;
  return new;
end $$;
revoke execute on function public.init_recognition() from public,anon,authenticated;
create trigger recognition_defaults after insert on public.recognition_settings
  for each row execute function public.init_recognition();
create trigger organization_recognition after insert on public.organizations
  for each row execute function public.init_recognition();
insert into public.recognition_settings(organization_id) select id from public.organizations;

-- All writes run through authenticated server actions. Recheck the session's
-- membership inside the transaction; never accept a sender or role from a form.
create function public.send_recognition(
  p_org uuid,p_user uuid,p_to uuid[],p_badge uuid,p_body text,p_public boolean
) returns void language plpgsql security invoker set search_path='' as $$
declare
  sender uuid;
  target record;
  post uuid;
  relation text;
  delivered int:=0;
begin
  select e.id into sender from public.organization_memberships m
    join public.employees e on e.id=m.employee_id and e.organization_id=m.organization_id
    where m.organization_id=p_org and m.user_id=p_user and e.status='active'
      and m.roles && array['employee','manager'] for share of m,e;
  if sender is null or coalesce(cardinality(p_to),0) not between 1 and 20 or sender=any(p_to)
    or not exists(select 1 from public.recognition_badges where id=p_badge and organization_id=p_org)
    then raise exception 'Invalid recognition details'; end if;
  if p_public then
    perform 1 from public.recognition_settings where organization_id=p_org and wall_enabled for share;
    if not found then raise exception 'Company wall disabled'; end if;
    insert into public.recognitions(organization_id,from_employee_id,kind,body,is_public,badge_id)
      values(p_org,sender,'peer',btrim(p_body),true,p_badge) returning id into post;
  end if;
  for target in select id,manager_employee_id from public.employees
    where organization_id=p_org and status='active' and id=any(p_to) for share
  loop
    relation:=case when target.manager_employee_id=sender then 'manager' else 'peer' end;
    if p_public then
      insert into public.recognition_recipients(post_id,employee_id,kind) values(post,target.id,relation);
    else
      insert into public.recognitions(organization_id,from_employee_id,to_employee_id,kind,body,badge_id)
        values(p_org,sender,target.id,relation,btrim(p_body),p_badge) returning id into post;
    end if;
    -- Do not put note text or other recipients in the notification outbox.
    insert into public.notification_outbox(organization_id,recipient_user_id,channel,template,payload,idempotency_key)
      select p_org,user_id,'in_app','recognition.received',jsonb_build_object('postId',post),
        'recognition:'||post||':'||user_id
      from public.organization_memberships where organization_id=p_org and employee_id=target.id;
    delivered:=delivered+1;
  end loop;
  if delivered<>cardinality(p_to) then raise exception 'Choose active colleagues in your organisation'; end if;
end $$;
revoke execute on function public.send_recognition(uuid,uuid,uuid[],uuid,text,boolean) from public,anon,authenticated;
grant execute on function public.send_recognition(uuid,uuid,uuid[],uuid,text,boolean) to service_role;

create function public.act_on_recognition(
  p_org uuid,p_user uuid,p_post uuid,p_action text,p_reason text default null
) returns void language plpgsql security invoker set search_path='' as $$
declare
  actor uuid;
  author uuid;
  access_roles text[];
begin
  select employee_id,roles into actor,access_roles from public.organization_memberships
    where organization_id=p_org and user_id=p_user for share;
  if not found then raise exception 'Not a member'; end if;
  select from_employee_id into author from public.recognitions
    where id=p_post and organization_id=p_org and is_public and removed_at is null for update;
  if not found then raise exception 'Post unavailable'; end if;
  if p_action in ('remove','dismiss') then
    if not (access_roles && array['hr_administrator','organization_owner']) then raise exception 'HR only'; end if;
    update public.recognition_reports set resolved_at=now(),resolved_by=p_user
      where post_id=p_post and resolved_at is null;
    if not found then raise exception 'Report already resolved'; end if;
    if p_action='remove' then update public.recognitions set removed_at=now() where id=p_post; end if;
    return;
  end if;
  perform 1 from public.recognition_settings where organization_id=p_org and wall_enabled for share;
  if not found or not (access_roles && array['employee','manager']) or not exists (
    select 1 from public.employees where id=actor and organization_id=p_org and status='active'
  ) then raise exception 'Post unavailable'; end if;
  if p_action='like' then
    insert into public.recognition_reactions(post_id,employee_id) values(p_post,actor) on conflict do nothing;
  elsif p_action='unlike' then
    delete from public.recognition_reactions where post_id=p_post and employee_id=actor;
  elsif p_action='report' and actor<>author then
    insert into public.recognition_reports(post_id,employee_id,reason) values(p_post,actor,p_reason);
  else raise exception 'Invalid action';
  end if;
end $$;
revoke execute on function public.act_on_recognition(uuid,uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.act_on_recognition(uuid,uuid,uuid,text,text) to service_role;

-- Use the caller's RLS policies for both private and shared deliveries.
create view public.recognition_deliveries with (security_invoker=true) as
  select r.id as post_id,r.organization_id,r.from_employee_id,r.to_employee_id,r.kind,r.created_at,r.badge_id,r.is_public
    from public.recognitions r where not r.is_public
  union all
  select r.id,r.organization_id,r.from_employee_id,t.employee_id,t.kind,r.created_at,r.badge_id,r.is_public
    from public.recognitions r join public.recognition_recipients t on t.post_id=r.id where r.is_public;
revoke all on public.recognition_deliveries from public,anon,authenticated;
grant select on public.recognition_deliveries to authenticated;

-- Filter and paginate before joining people, reactions or reports. The same
-- query powers the dashboard's three latest received notes.
create function public.recognition_feed(
  p_org uuid,p_tab text,p_badge uuid default null,p_note uuid default null,
  p_offset int default 0,p_limit int default 13
) returns setof jsonb language sql stable security invoker set search_path='' as $$
  with viewer as (
    select m.employee_id as me, m.roles, s.wall_enabled
    from public.organization_memberships m join public.recognition_settings s using(organization_id)
    where m.user_id=(select auth.uid()) and m.organization_id=p_org
  ), feed as (
    select r.*,v.me
    from public.recognitions r cross join viewer v
    where r.organization_id=p_org and (p_badge is null or r.badge_id=p_badge)
      and (p_note is null or r.id=p_note)
      and (not r.is_public or v.wall_enabled or p_tab='reports')
      and case p_tab
        when 'reports' then r.is_public and v.roles && array['hr_administrator','organization_owner']
          and exists(select 1 from public.recognition_reports a where a.post_id=r.id and a.resolved_at is null)
        when 'wall' then r.is_public
        when 'sent' then r.from_employee_id=v.me
        when 'received' then r.to_employee_id=v.me or exists(
          select 1 from public.recognition_recipients t where t.post_id=r.id and t.employee_id=v.me)
        when 'team' then 'manager'=any(v.roles) and (r.is_public or r.from_employee_id=v.me)
          and exists (
            select 1 from public.recognition_deliveries d join public.employees e on d.to_employee_id=e.id
            where d.post_id=r.id and e.manager_employee_id=v.me and e.status='active' and e.organization_id=p_org)
        else false end
    order by r.created_at desc,r.id desc limit least(p_limit,13) offset greatest(0,p_offset)
  )
  select jsonb_build_object(
    'id',f.id,'author',jsonb_build_object('id',a.id,'name',a.full_name),
    'recipients',rec.people,'manager',rec.manager,'badgeId',f.badge_id,
    'body',f.body,'createdAt',f.created_at,'isPublic',f.is_public,
    'likes',likes.total,'liked',coalesce(likes.mine,false),
    'reported',exists(select 1 from public.recognition_reports where post_id=f.id and employee_id=f.me),
    'reasons',case when p_tab='reports' then array(select distinct reason from public.recognition_reports
      where post_id=f.id and resolved_at is null) else array[]::text[] end
  )
  from feed f join public.employees a on a.id=f.from_employee_id and a.organization_id=p_org
  cross join lateral (
    select coalesce(jsonb_agg(jsonb_build_object('id',e.id,'name',e.full_name) order by e.full_name),'[]') people,
      coalesce(bool_or(d.kind='manager') filter(where e.id=f.me),bool_and(d.kind='manager'),false) manager
    from public.recognition_deliveries d join public.employees e on e.id=d.to_employee_id and e.organization_id=p_org
    where d.post_id=f.id
  ) rec
  cross join lateral (
    select count(*) total,bool_or(employee_id=f.me) mine from public.recognition_reactions where post_id=f.id
  ) likes order by f.created_at desc,f.id desc
$$;

create function public.recognition_summary(p_org uuid,p_portal text)
returns jsonb language sql stable security invoker set search_path='' as $$
  with viewer as (
    select m.employee_id as me,m.roles,s.wall_enabled,
      date_trunc('month',now(),o.timezone) as month_start
    from public.organization_memberships m join public.recognition_settings s using(organization_id)
    join public.organizations o on o.id=m.organization_id
    where m.user_id=(select auth.uid()) and m.organization_id=p_org
  ), mine as (
    select d.badge_id,d.created_at from public.recognition_deliveries d cross join viewer v
    where d.organization_id=p_org and d.to_employee_id=v.me and (not d.is_public or v.wall_enabled)
  )
  select case when p_portal='hr' and v.roles && array['hr_administrator','organization_owner'] then
    jsonb_build_object('reportCount',(select count(distinct a.post_id) from public.recognition_reports a
      join public.recognitions r on r.id=a.post_id where r.organization_id=p_org and a.resolved_at is null))
  else jsonb_build_object(
    'received',(select count(*) from mine where created_at>=v.month_start),
    'sent',(select count(*) from public.recognitions r where r.organization_id=p_org and r.from_employee_id=v.me
      and r.created_at>=v.month_start and (not r.is_public or v.wall_enabled)),
    'collection',array(select jsonb_build_object('badgeId',badge_id,'count',count(*)) from mine
      where badge_id is not null group by badge_id order by count(*) desc,badge_id),
    'team',array(
      select jsonb_build_object('id',e.id,'lastAt',max(d.created_at),
        'thisMonth',coalesce(max(d.created_at)>=v.month_start,false))
      from public.employees e left join public.recognition_deliveries d on d.to_employee_id=e.id
        and d.organization_id=p_org and ((d.is_public and v.wall_enabled) or (not d.is_public and d.from_employee_id=v.me))
      where p_portal='manager' and 'manager'=any(v.roles) and e.organization_id=p_org
        and e.status='active' and e.manager_employee_id=v.me
      group by e.id order by e.full_name
    )
  ) end from viewer v
$$;
revoke execute on function public.recognition_feed(uuid,text,uuid,uuid,int,int),
  public.recognition_summary(uuid,text) from public,anon;
grant execute on function public.recognition_feed(uuid,text,uuid,uuid,int,int),
  public.recognition_summary(uuid,text) to authenticated;
