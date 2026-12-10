-- Phase 1: additive Asikon public course catalog foundation.
-- Existing asikon_courses, asikon_topics, learner records and storage are untouched.

create table public.asikon_platform_roles (
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('instructor','reviewer','admin')),
  granted_by uuid references auth.users(id) on delete set null,
  grant_source text not null default 'manual'
    check (grant_source in ('manual','verified_teacher_import','system')),
  created_at timestamptz not null default now(),
  primary key (user_id, role)
);

create table public.asikon_course_categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.asikon_course_category_localizations (
  category_id uuid not null references public.asikon_course_categories(id) on delete cascade,
  locale text not null check (locale in ('en','bn')),
  title text not null check (char_length(trim(title)) between 1 and 120),
  description text not null default '' check (char_length(description) <= 1200),
  primary key (category_id, locale)
);

create table public.asikon_course_subcategories (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.asikon_course_categories(id) on delete cascade,
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (category_id, slug),
  unique (id, category_id)
);

create table public.asikon_course_subcategory_localizations (
  subcategory_id uuid not null references public.asikon_course_subcategories(id) on delete cascade,
  locale text not null check (locale in ('en','bn')),
  title text not null check (char_length(trim(title)) between 1 and 120),
  description text not null default '' check (char_length(description) <= 1200),
  primary key (subcategory_id, locale)
);

create table public.asikon_platform_courses (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  category_id uuid not null references public.asikon_course_categories(id) on delete restrict,
  subcategory_id uuid,
  owner_id uuid not null references auth.users(id) on delete cascade,
  level text not null default 'beginner'
    check (level in ('beginner','foundational','intermediate','advanced','all')),
  language_mode text not null default 'both'
    check (language_mode in ('en','bn','both')),
  status text not null default 'draft'
    check (status in ('draft','in_review','published','archived')),
  visibility text not null default 'private'
    check (visibility in ('private','public')),
  estimated_minutes integer not null default 0
    check (estimated_minutes between 0 and 1000000),
  currency char(3) not null default 'BDT',
  regular_price_paisa bigint not null default 0
    check (regular_price_paisa >= 0),
  offer_price_paisa bigint
    check (offer_price_paisa is null or offer_price_paisa >= 0),
  offer_active boolean not null default false,
  published_at timestamptz,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, category_id),
  foreign key (subcategory_id, category_id)
    references public.asikon_course_subcategories(id, category_id) on delete restrict,
  check (offer_price_paisa is null or offer_price_paisa <= regular_price_paisa),
  check (status <> 'published' or visibility = 'public'),
  check (status <> 'published' or published_at is not null),
  check (status <> 'archived' or archived_at is not null)
);

create table public.asikon_course_localizations (
  course_id uuid not null references public.asikon_platform_courses(id) on delete cascade,
  locale text not null check (locale in ('en','bn')),
  title text not null check (char_length(trim(title)) between 1 and 180),
  summary text not null default '' check (char_length(summary) <= 1200),
  description text not null default '' check (char_length(description) <= 12000),
  learning_outcomes jsonb not null default '[]'::jsonb
    check (jsonb_typeof(learning_outcomes) = 'array' and jsonb_array_length(learning_outcomes) <= 30),
  prerequisites jsonb not null default '[]'::jsonb
    check (jsonb_typeof(prerequisites) = 'array' and jsonb_array_length(prerequisites) <= 30),
  primary key (course_id, locale)
);

create table public.asikon_course_skills (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.asikon_platform_courses(id) on delete cascade,
  skill_key text not null check (char_length(trim(skill_key)) between 1 and 100),
  level text not null default 'foundational'
    check (level in ('beginner','foundational','intermediate','advanced')),
  sort_order integer not null default 0,
  unique (course_id, skill_key)
);

create table public.asikon_course_prerequisites (
  course_id uuid not null references public.asikon_platform_courses(id) on delete cascade,
  prerequisite_course_id uuid not null references public.asikon_platform_courses(id) on delete restrict,
  requirement text not null default 'recommended'
    check (requirement in ('required','recommended')),
  primary key (course_id, prerequisite_course_id),
  check (course_id <> prerequisite_course_id)
);

create table public.asikon_course_instructors (
  course_id uuid not null references public.asikon_platform_courses(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'instructor'
    check (role in ('owner','instructor','reviewer')),
  assigned_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (course_id, user_id)
);

create table public.asikon_course_modules (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.asikon_platform_courses(id) on delete cascade,
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  sort_order integer not null default 0,
  is_required boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (course_id, slug),
  unique (id, course_id)
);

create table public.asikon_course_module_localizations (
  module_id uuid not null references public.asikon_course_modules(id) on delete cascade,
  locale text not null check (locale in ('en','bn')),
  title text not null check (char_length(trim(title)) between 1 and 180),
  description text not null default '' check (char_length(description) <= 4000),
  learning_objectives jsonb not null default '[]'::jsonb
    check (jsonb_typeof(learning_objectives) = 'array' and jsonb_array_length(learning_objectives) <= 30),
  primary key (module_id, locale)
);

create table public.asikon_course_topics (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.asikon_platform_courses(id) on delete cascade,
  module_id uuid not null,
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  sort_order integer not null default 0,
  is_required boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (module_id, slug),
  unique (id, course_id),
  foreign key (module_id, course_id)
    references public.asikon_course_modules(id, course_id) on delete cascade
);

create table public.asikon_course_topic_localizations (
  topic_id uuid not null references public.asikon_course_topics(id) on delete cascade,
  locale text not null check (locale in ('en','bn')),
  title text not null check (char_length(trim(title)) between 1 and 180),
  description text not null default '' check (char_length(description) <= 6000),
  primary key (topic_id, locale)
);

create table public.asikon_course_lessons (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.asikon_platform_courses(id) on delete cascade,
  topic_id uuid not null,
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  lesson_type text not null default 'reading'
    check (lesson_type in ('video','reading','exercise','lab','discussion','project')),
  sort_order integer not null default 0,
  estimated_minutes integer not null default 0
    check (estimated_minutes between 0 and 100000),
  is_required boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (topic_id, slug),
  unique (id, topic_id, course_id),
  foreign key (topic_id, course_id)
    references public.asikon_course_topics(id, course_id) on delete cascade
);

create table public.asikon_course_lesson_localizations (
  lesson_id uuid not null references public.asikon_course_lessons(id) on delete cascade,
  locale text not null check (locale in ('en','bn')),
  title text not null check (char_length(trim(title)) between 1 and 180),
  instructions text not null default '' check (char_length(instructions) <= 6000),
  content text not null default '' check (char_length(content) <= 20000),
  expected_outcome text not null default '' check (char_length(expected_outcome) <= 2000),
  primary key (lesson_id, locale)
);

create table public.asikon_learning_resources (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.asikon_platform_courses(id) on delete cascade,
  topic_id uuid,
  lesson_id uuid,
  resource_type text not null
    check (resource_type in ('video','class','article','documentation','book','pdf','notes','repository','tutorial','exercise','dataset','tool','project','reference','code_example')),
  provider text not null default '' check (char_length(provider) <= 160),
  source_url text not null check (
    char_length(source_url) between 8 and 2048
    and source_url ~ '^https?://'
  ),
  access_model text not null default 'unknown'
    check (access_model in ('free','paid','account_required','unknown')),
  language text not null default 'en'
    check (language in ('en','bn','both','multilingual','unknown')),
  difficulty text not null default 'all'
    check (difficulty in ('beginner','foundational','intermediate','advanced','all')),
  estimated_minutes integer not null default 0
    check (estimated_minutes between 0 and 100000),
  license_note text not null default '' check (char_length(license_note) <= 500),
  author text not null default '' check (char_length(author) <= 180),
  last_reviewed_at timestamptz,
  status text not null default 'draft'
    check (status in ('draft','reviewed','published','broken','archived')),
  added_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, course_id),
  foreign key (topic_id, course_id)
    references public.asikon_course_topics(id, course_id) on delete cascade,
  foreign key (lesson_id, topic_id, course_id)
    references public.asikon_course_lessons(id, topic_id, course_id) on delete cascade,
  check (lesson_id is null or topic_id is not null)
);

create table public.asikon_learning_resource_localizations (
  resource_id uuid not null references public.asikon_learning_resources(id) on delete cascade,
  locale text not null check (locale in ('en','bn')),
  title text not null check (char_length(trim(title)) between 1 and 180),
  description text not null default '' check (char_length(description) <= 3000),
  primary key (resource_id, locale)
);

create table public.asikon_course_resource_tags (
  resource_id uuid not null references public.asikon_learning_resources(id) on delete cascade,
  tag text not null check (char_length(trim(tag)) between 1 and 60),
  primary key (resource_id, tag)
);

create table public.asikon_course_audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users(id) on delete set null,
  actor_role text not null default current_user,
  action text not null check (action in ('insert','update','delete')),
  entity_table text not null,
  entity_id text not null,
  before_data jsonb,
  after_data jsonb,
  created_at timestamptz not null default now()
);

create index asikon_course_subcategories_category_order
  on public.asikon_course_subcategories(category_id, sort_order);
create index asikon_platform_courses_catalog
  on public.asikon_platform_courses(category_id, subcategory_id, status, visibility);
create index asikon_platform_courses_owner
  on public.asikon_platform_courses(owner_id, status, updated_at desc);
create index asikon_course_instructors_user
  on public.asikon_course_instructors(user_id, role, course_id);
create index asikon_course_modules_order
  on public.asikon_course_modules(course_id, sort_order);
create index asikon_course_topics_order
  on public.asikon_course_topics(module_id, sort_order);
create index asikon_course_lessons_order
  on public.asikon_course_lessons(topic_id, sort_order);
create index asikon_learning_resources_course
  on public.asikon_learning_resources(course_id, status, resource_type);
create index asikon_learning_resources_topic
  on public.asikon_learning_resources(topic_id, status);
create index asikon_course_audit_log_entity
  on public.asikon_course_audit_log(entity_table, entity_id, created_at desc);

create or replace function public.asikon_has_platform_role(p_role text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null and exists (
    select 1 from public.asikon_platform_roles r
    where r.user_id = auth.uid() and r.role = p_role
  );
$$;

create or replace function public.asikon_can_view_course(p_course_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null and (
    public.asikon_has_platform_role('admin')
    or exists (
      select 1
      from public.asikon_platform_courses c
      where c.id = p_course_id
        and (
          (c.status = 'published' and c.visibility = 'public')
          or c.owner_id = auth.uid()
          or exists (
            select 1 from public.asikon_course_instructors ci
            where ci.course_id = c.id and ci.user_id = auth.uid()
          )
        )
    )
  );
$$;

create or replace function public.asikon_can_manage_course(p_course_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null and (
    public.asikon_has_platform_role('admin')
    or exists (
      select 1 from public.asikon_course_instructors ci
      where ci.course_id = p_course_id
        and ci.user_id = auth.uid()
        and ci.role in ('owner','instructor')
    )
  );
$$;

create or replace function public.asikon_can_edit_course(p_course_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.asikon_has_platform_role('admin')
    or (
      public.asikon_can_manage_course(p_course_id)
      and exists (
        select 1 from public.asikon_platform_courses c
        where c.id = p_course_id and c.status in ('draft','in_review')
      )
    );
$$;

create or replace function public.asikon_course_audit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_before jsonb;
  v_after jsonb;
  v_id text;
begin
  if tg_op = 'DELETE' then
    v_before := to_jsonb(old);
    v_id := coalesce(v_before->>'id', v_before->>'course_id', v_before->>'module_id', v_before->>'topic_id', v_before->>'lesson_id', v_before->>'resource_id', v_before->>'category_id', v_before->>'subcategory_id', v_before->>'user_id', '');
  else
    v_after := to_jsonb(new);
    v_id := coalesce(v_after->>'id', v_after->>'course_id', v_after->>'module_id', v_after->>'topic_id', v_after->>'lesson_id', v_after->>'resource_id', v_after->>'category_id', v_after->>'subcategory_id', v_after->>'user_id', '');
    if tg_op = 'UPDATE' then v_before := to_jsonb(old); end if;
  end if;

  insert into public.asikon_course_audit_log(
    actor_id, actor_role, action, entity_table, entity_id, before_data, after_data
  ) values (
    auth.uid(), case when auth.uid() is null then current_user else coalesce((select string_agg(r.role, ',') from public.asikon_platform_roles r where r.user_id = auth.uid()), 'student') end, lower(tg_op), tg_table_name, v_id, v_before, v_after
  );

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

create or replace function public.asikon_course_touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace function public.asikon_course_assign_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.asikon_course_instructors(course_id, user_id, role, assigned_by)
  values (new.id, new.owner_id, 'owner', auth.uid())
  on conflict (course_id, user_id) do update set role = 'owner';
  return new;
end;
$$;

create trigger asikon_course_categories_touch
before update on public.asikon_course_categories
for each row execute function public.asikon_course_touch_updated_at();

create trigger asikon_course_subcategories_touch
before update on public.asikon_course_subcategories
for each row execute function public.asikon_course_touch_updated_at();

create trigger asikon_platform_courses_touch
before update on public.asikon_platform_courses
for each row execute function public.asikon_course_touch_updated_at();

create trigger asikon_course_modules_touch
before update on public.asikon_course_modules
for each row execute function public.asikon_course_touch_updated_at();

create trigger asikon_course_topics_touch
before update on public.asikon_course_topics
for each row execute function public.asikon_course_touch_updated_at();

create trigger asikon_course_lessons_touch
before update on public.asikon_course_lessons
for each row execute function public.asikon_course_touch_updated_at();

create trigger asikon_learning_resources_touch
before update on public.asikon_learning_resources
for each row execute function public.asikon_course_touch_updated_at();

create trigger asikon_platform_courses_assign_owner
after insert on public.asikon_platform_courses
for each row execute function public.asikon_course_assign_owner();

create trigger asikon_platform_courses_audit
after insert or update or delete on public.asikon_platform_courses
for each row execute function public.asikon_course_audit();

create trigger asikon_platform_roles_audit
after insert or update or delete on public.asikon_platform_roles
for each row execute function public.asikon_course_audit();

create trigger asikon_course_instructors_audit
after insert or update or delete on public.asikon_course_instructors
for each row execute function public.asikon_course_audit();

-- Record privileged taxonomy and curriculum/resource changes for reviewability.
create trigger asikon_course_categories_audit
after insert or update or delete on public.asikon_course_categories
for each row execute function public.asikon_course_audit();

create trigger asikon_course_category_localizations_audit
after insert or update or delete on public.asikon_course_category_localizations
for each row execute function public.asikon_course_audit();

create trigger asikon_course_subcategories_audit
after insert or update or delete on public.asikon_course_subcategories
for each row execute function public.asikon_course_audit();

create trigger asikon_course_subcategory_localizations_audit
after insert or update or delete on public.asikon_course_subcategory_localizations
for each row execute function public.asikon_course_audit();

create trigger asikon_course_localizations_audit
after insert or update or delete on public.asikon_course_localizations
for each row execute function public.asikon_course_audit();

create trigger asikon_course_skills_audit
after insert or update or delete on public.asikon_course_skills
for each row execute function public.asikon_course_audit();

create trigger asikon_course_prerequisites_audit
after insert or update or delete on public.asikon_course_prerequisites
for each row execute function public.asikon_course_audit();

create trigger asikon_course_modules_audit
after insert or update or delete on public.asikon_course_modules
for each row execute function public.asikon_course_audit();

create trigger asikon_course_module_localizations_audit
after insert or update or delete on public.asikon_course_module_localizations
for each row execute function public.asikon_course_audit();

create trigger asikon_course_topics_audit
after insert or update or delete on public.asikon_course_topics
for each row execute function public.asikon_course_audit();

create trigger asikon_course_topic_localizations_audit
after insert or update or delete on public.asikon_course_topic_localizations
for each row execute function public.asikon_course_audit();

create trigger asikon_course_lessons_audit
after insert or update or delete on public.asikon_course_lessons
for each row execute function public.asikon_course_audit();

create trigger asikon_course_lesson_localizations_audit
after insert or update or delete on public.asikon_course_lesson_localizations
for each row execute function public.asikon_course_audit();

create trigger asikon_learning_resources_audit
after insert or update or delete on public.asikon_learning_resources
for each row execute function public.asikon_course_audit();

create trigger asikon_learning_resource_localizations_audit
after insert or update or delete on public.asikon_learning_resource_localizations
for each row execute function public.asikon_course_audit();

create trigger asikon_course_resource_tags_audit
after insert or update or delete on public.asikon_course_resource_tags
for each row execute function public.asikon_course_audit();

-- Existing administrator-verified teachers retain their verified instructor capability.
insert into public.asikon_platform_roles(user_id, role, grant_source)
select t.user_id, 'instructor', 'verified_teacher_import'
from public.asikon_teachers t
where t.verified is true
on conflict (user_id, role) do nothing;

do $$
declare
  t text;
begin
  foreach t in array array[
    'asikon_platform_roles',
    'asikon_course_categories',
    'asikon_course_category_localizations',
    'asikon_course_subcategories',
    'asikon_course_subcategory_localizations',
    'asikon_platform_courses',
    'asikon_course_localizations',
    'asikon_course_skills',
    'asikon_course_prerequisites',
    'asikon_course_instructors',
    'asikon_course_modules',
    'asikon_course_module_localizations',
    'asikon_course_topics',
    'asikon_course_topic_localizations',
    'asikon_course_lessons',
    'asikon_course_lesson_localizations',
    'asikon_learning_resources',
    'asikon_learning_resource_localizations',
    'asikon_course_resource_tags',
    'asikon_course_audit_log'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end;
$$;

grant select, insert, update, delete on
  public.asikon_platform_roles,
  public.asikon_course_categories,
  public.asikon_course_category_localizations,
  public.asikon_course_subcategories,
  public.asikon_course_subcategory_localizations,
  public.asikon_platform_courses,
  public.asikon_course_localizations,
  public.asikon_course_skills,
  public.asikon_course_prerequisites,
  public.asikon_course_instructors,
  public.asikon_course_modules,
  public.asikon_course_module_localizations,
  public.asikon_course_topics,
  public.asikon_course_topic_localizations,
  public.asikon_course_lessons,
  public.asikon_course_lesson_localizations,
  public.asikon_learning_resources,
  public.asikon_learning_resource_localizations,
  public.asikon_course_resource_tags
to authenticated;

grant select on public.asikon_course_audit_log to authenticated;
grant usage, select on sequence public.asikon_course_audit_log_id_seq to authenticated;

grant all on
  public.asikon_platform_roles,
  public.asikon_course_categories,
  public.asikon_course_category_localizations,
  public.asikon_course_subcategories,
  public.asikon_course_subcategory_localizations,
  public.asikon_platform_courses,
  public.asikon_course_localizations,
  public.asikon_course_skills,
  public.asikon_course_prerequisites,
  public.asikon_course_instructors,
  public.asikon_course_modules,
  public.asikon_course_module_localizations,
  public.asikon_course_topics,
  public.asikon_course_topic_localizations,
  public.asikon_course_lessons,
  public.asikon_course_lesson_localizations,
  public.asikon_learning_resources,
  public.asikon_learning_resource_localizations,
  public.asikon_course_resource_tags,
  public.asikon_course_audit_log
to service_role;

revoke all on function public.asikon_has_platform_role(text) from public, anon;
revoke all on function public.asikon_can_view_course(uuid) from public, anon;
revoke all on function public.asikon_can_manage_course(uuid) from public, anon;
revoke all on function public.asikon_can_edit_course(uuid) from public, anon;
revoke all on function public.asikon_course_audit() from public, anon, authenticated;
revoke all on function public.asikon_course_touch_updated_at() from public, anon, authenticated;
revoke all on function public.asikon_course_assign_owner() from public, anon, authenticated;
grant execute on function public.asikon_has_platform_role(text) to authenticated;
grant execute on function public.asikon_can_view_course(uuid) to authenticated;
grant execute on function public.asikon_can_manage_course(uuid) to authenticated;
grant execute on function public.asikon_can_edit_course(uuid) to authenticated;

create policy asikon_platform_roles_read
on public.asikon_platform_roles for select to authenticated
using (user_id = (select auth.uid()) or public.asikon_has_platform_role('admin'));

create policy asikon_platform_roles_admin_insert
on public.asikon_platform_roles for insert to authenticated
with check (
  public.asikon_has_platform_role('admin')
  and role in ('instructor','reviewer')
);

create policy asikon_platform_roles_admin_update
on public.asikon_platform_roles for update to authenticated
using (public.asikon_has_platform_role('admin') and role <> 'admin')
with check (public.asikon_has_platform_role('admin') and role in ('instructor','reviewer'));

create policy asikon_platform_roles_admin_delete
on public.asikon_platform_roles for delete to authenticated
using (public.asikon_has_platform_role('admin') and role <> 'admin');

create policy asikon_course_categories_read
on public.asikon_course_categories for select to authenticated
using (is_active or public.asikon_has_platform_role('admin'));

create policy asikon_course_categories_admin_manage
on public.asikon_course_categories for all to authenticated
using (public.asikon_has_platform_role('admin'))
with check (public.asikon_has_platform_role('admin'));

create policy asikon_course_category_localizations_read
on public.asikon_course_category_localizations for select to authenticated
using (
  exists (
    select 1 from public.asikon_course_categories c
    where c.id = category_id and (c.is_active or public.asikon_has_platform_role('admin'))
  )
);

create policy asikon_course_category_localizations_admin_manage
on public.asikon_course_category_localizations for all to authenticated
using (public.asikon_has_platform_role('admin'))
with check (public.asikon_has_platform_role('admin'));

create policy asikon_course_subcategories_read
on public.asikon_course_subcategories for select to authenticated
using (
  is_active and exists (
    select 1 from public.asikon_course_categories c
    where c.id = category_id and c.is_active
  )
  or public.asikon_has_platform_role('admin')
);

create policy asikon_course_subcategories_admin_manage
on public.asikon_course_subcategories for all to authenticated
using (public.asikon_has_platform_role('admin'))
with check (public.asikon_has_platform_role('admin'));

create policy asikon_course_subcategory_localizations_read
on public.asikon_course_subcategory_localizations for select to authenticated
using (
  exists (
    select 1
    from public.asikon_course_subcategories s
    join public.asikon_course_categories c on c.id = s.category_id
    where s.id = subcategory_id and s.is_active and c.is_active
  )
  or public.asikon_has_platform_role('admin')
);

create policy asikon_course_subcategory_localizations_admin_manage
on public.asikon_course_subcategory_localizations for all to authenticated
using (public.asikon_has_platform_role('admin'))
with check (public.asikon_has_platform_role('admin'));

create policy asikon_platform_courses_read
on public.asikon_platform_courses for select to authenticated
using (public.asikon_can_view_course(id));

create policy asikon_platform_courses_instructor_create
on public.asikon_platform_courses for insert to authenticated
with check (
  public.asikon_has_platform_role('admin')
  or (
    owner_id = (select auth.uid())
    and public.asikon_has_platform_role('instructor')
    and status = 'draft'
    and visibility = 'private'
  )
);

create policy asikon_platform_courses_manage
on public.asikon_platform_courses for update to authenticated
using (public.asikon_can_manage_course(id))
with check (
  public.asikon_has_platform_role('admin')
  or (
    public.asikon_can_manage_course(id)
    and status in ('draft','in_review')
  )
);

create policy asikon_platform_courses_delete
on public.asikon_platform_courses for delete to authenticated
using (
  public.asikon_has_platform_role('admin')
  or (public.asikon_can_manage_course(id) and status = 'draft')
);

create policy asikon_course_instructors_read
on public.asikon_course_instructors for select to authenticated
using (
  user_id = (select auth.uid())
  or public.asikon_has_platform_role('admin')
  or public.asikon_can_view_course(course_id)
);

create policy asikon_course_instructors_admin_manage
on public.asikon_course_instructors for all to authenticated
using (public.asikon_has_platform_role('admin'))
with check (public.asikon_has_platform_role('admin'));

create policy asikon_course_skills_read
on public.asikon_course_skills for select to authenticated
using (public.asikon_can_view_course(course_id));

create policy asikon_course_skills_manage
on public.asikon_course_skills for all to authenticated
using (public.asikon_can_edit_course(course_id))
with check (public.asikon_can_edit_course(course_id));

create policy asikon_course_prerequisites_read
on public.asikon_course_prerequisites for select to authenticated
using (public.asikon_can_view_course(course_id));

create policy asikon_course_prerequisites_manage
on public.asikon_course_prerequisites for all to authenticated
using (public.asikon_can_edit_course(course_id))
with check (public.asikon_can_edit_course(course_id));

create policy asikon_course_localizations_read
on public.asikon_course_localizations for select to authenticated
using (public.asikon_can_view_course(course_id));

create policy asikon_course_localizations_manage
on public.asikon_course_localizations for all to authenticated
using (public.asikon_can_edit_course(course_id))
with check (public.asikon_can_edit_course(course_id));

create policy asikon_course_modules_read
on public.asikon_course_modules for select to authenticated
using (public.asikon_can_view_course(course_id));

create policy asikon_course_modules_manage
on public.asikon_course_modules for all to authenticated
using (public.asikon_can_edit_course(course_id))
with check (public.asikon_can_edit_course(course_id));

create policy asikon_course_module_localizations_read
on public.asikon_course_module_localizations for select to authenticated
using (
  exists (
    select 1 from public.asikon_course_modules m
    where m.id = module_id and public.asikon_can_view_course(m.course_id)
  )
);

create policy asikon_course_module_localizations_manage
on public.asikon_course_module_localizations for all to authenticated
using (
  exists (
    select 1 from public.asikon_course_modules m
    where m.id = module_id and public.asikon_can_edit_course(m.course_id)
  )
)
with check (
  exists (
    select 1 from public.asikon_course_modules m
    where m.id = module_id and public.asikon_can_edit_course(m.course_id)
  )
);

create policy asikon_course_topics_read
on public.asikon_course_topics for select to authenticated
using (public.asikon_can_view_course(course_id));

create policy asikon_course_topics_manage
on public.asikon_course_topics for all to authenticated
using (public.asikon_can_edit_course(course_id))
with check (public.asikon_can_edit_course(course_id));

create policy asikon_course_topic_localizations_read
on public.asikon_course_topic_localizations for select to authenticated
using (
  exists (
    select 1 from public.asikon_course_topics t
    where t.id = topic_id and public.asikon_can_view_course(t.course_id)
  )
);

create policy asikon_course_topic_localizations_manage
on public.asikon_course_topic_localizations for all to authenticated
using (
  exists (
    select 1 from public.asikon_course_topics t
    where t.id = topic_id and public.asikon_can_edit_course(t.course_id)
  )
)
with check (
  exists (
    select 1 from public.asikon_course_topics t
    where t.id = topic_id and public.asikon_can_edit_course(t.course_id)
  )
);

create policy asikon_course_lessons_read
on public.asikon_course_lessons for select to authenticated
using (public.asikon_can_view_course(course_id));

create policy asikon_course_lessons_manage
on public.asikon_course_lessons for all to authenticated
using (public.asikon_can_edit_course(course_id))
with check (public.asikon_can_edit_course(course_id));

create policy asikon_course_lesson_localizations_read
on public.asikon_course_lesson_localizations for select to authenticated
using (
  exists (
    select 1 from public.asikon_course_lessons l
    where l.id = lesson_id and public.asikon_can_view_course(l.course_id)
  )
);

create policy asikon_course_lesson_localizations_manage
on public.asikon_course_lesson_localizations for all to authenticated
using (
  exists (
    select 1 from public.asikon_course_lessons l
    where l.id = lesson_id and public.asikon_can_edit_course(l.course_id)
  )
)
with check (
  exists (
    select 1 from public.asikon_course_lessons l
    where l.id = lesson_id and public.asikon_can_edit_course(l.course_id)
  )
);

create policy asikon_learning_resources_read
on public.asikon_learning_resources for select to authenticated
using (
  public.asikon_can_view_course(course_id)
  and (
    status = 'published'
    or public.asikon_can_manage_course(course_id)
    or public.asikon_has_platform_role('admin')
  )
);

create policy asikon_learning_resources_manage
on public.asikon_learning_resources for all to authenticated
using (
  public.asikon_has_platform_role('admin')
  or public.asikon_can_edit_course(course_id)
)
with check (
  public.asikon_has_platform_role('admin')
  or (
    public.asikon_can_edit_course(course_id)
    and added_by = (select auth.uid())
    and status = 'draft'
  )
);

create policy asikon_learning_resource_localizations_read
on public.asikon_learning_resource_localizations for select to authenticated
using (
  exists (
    select 1 from public.asikon_learning_resources r
    where r.id = resource_id
      and public.asikon_can_view_course(r.course_id)
      and (
        r.status = 'published'
        or public.asikon_can_manage_course(r.course_id)
        or public.asikon_has_platform_role('admin')
      )
  )
);

create policy asikon_learning_resource_localizations_manage
on public.asikon_learning_resource_localizations for all to authenticated
using (
  exists (
    select 1 from public.asikon_learning_resources r
    where r.id = resource_id and public.asikon_can_edit_course(r.course_id)
  )
)
with check (
  exists (
    select 1 from public.asikon_learning_resources r
    where r.id = resource_id and public.asikon_can_edit_course(r.course_id)
  )
);

create policy asikon_course_resource_tags_read
on public.asikon_course_resource_tags for select to authenticated
using (
  exists (
    select 1 from public.asikon_learning_resources r
    where r.id = resource_id
      and public.asikon_can_view_course(r.course_id)
      and (
        r.status = 'published'
        or public.asikon_can_manage_course(r.course_id)
        or public.asikon_has_platform_role('admin')
      )
  )
);

create policy asikon_course_resource_tags_manage
on public.asikon_course_resource_tags for all to authenticated
using (
  exists (
    select 1 from public.asikon_learning_resources r
    where r.id = resource_id and public.asikon_can_edit_course(r.course_id)
  )
)
with check (
  exists (
    select 1 from public.asikon_learning_resources r
    where r.id = resource_id and public.asikon_can_edit_course(r.course_id)
  )
);

create policy asikon_course_audit_log_admin_read
on public.asikon_course_audit_log for select to authenticated
using (public.asikon_has_platform_role('admin'));
