create table public.courses (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  title text not null,
  created_at timestamptz not null default now()
);

create table public.course_lessons (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete cascade,
  title text not null,
  body text not null default '',
  sort_order integer not null default 0
);

create table public.course_enrolments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete cascade,
  employee_id uuid not null references public.employees(id) on delete cascade,
  enrolled_at timestamptz not null default now(),
  unique (course_id, employee_id)
);

create table public.lesson_completions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  lesson_id uuid not null references public.course_lessons(id) on delete cascade,
  employee_id uuid not null references public.employees(id) on delete cascade,
  completed_at timestamptz not null default now(),
  unique (lesson_id, employee_id)
);

alter table public.courses enable row level security;
alter table public.course_lessons enable row level security;
alter table public.course_enrolments enable row level security;
alter table public.lesson_completions enable row level security;

create policy courses_org on public.courses for all
  using (organization_id in (select public.current_user_org_ids()))
  with check (organization_id in (select public.current_user_org_ids()));
create policy course_lessons_org on public.course_lessons for all
  using (organization_id in (select public.current_user_org_ids()))
  with check (organization_id in (select public.current_user_org_ids()));
create policy course_enrolments_org on public.course_enrolments for all
  using (organization_id in (select public.current_user_org_ids()))
  with check (organization_id in (select public.current_user_org_ids()));
create policy lesson_completions_org on public.lesson_completions for all
  using (organization_id in (select public.current_user_org_ids()))
  with check (organization_id in (select public.current_user_org_ids()));

create index idx_course_lessons_course on public.course_lessons (course_id, sort_order);
create index idx_course_enrolments_employee on public.course_enrolments (employee_id);
create index idx_lesson_completions_employee on public.lesson_completions (employee_id);

grant all on table public.courses to anon, authenticated, service_role;
grant all on table public.course_lessons to anon, authenticated, service_role;
grant all on table public.course_enrolments to anon, authenticated, service_role;
grant all on table public.lesson_completions to anon, authenticated, service_role;
