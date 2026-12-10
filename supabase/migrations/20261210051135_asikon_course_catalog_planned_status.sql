
alter table public.asikon_platform_courses
  drop constraint asikon_platform_courses_status_check;

alter table public.asikon_platform_courses
  add constraint asikon_platform_courses_status_check
  check (status in ('draft','in_review','planned','published','archived'));

alter table public.asikon_platform_courses
  add column sort_order integer not null default 0;

alter table public.asikon_platform_courses
  add constraint asikon_platform_courses_planned_public_check
  check (status <> 'planned' or visibility = 'public');

create index asikon_platform_courses_category_order
  on public.asikon_platform_courses(category_id, sort_order, status, visibility);

create or replace function asikon_private.can_view_course(p_course_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null and (
    asikon_private.has_platform_role('admin')
    or exists (
      select 1
      from public.asikon_platform_courses c
      where c.id = p_course_id
        and (
          (c.status in ('published','planned') and c.visibility = 'public')
          or c.owner_id = auth.uid()
          or exists (
            select 1
            from public.asikon_course_instructors ci
            where ci.course_id = c.id and ci.user_id = auth.uid()
          )
        )
    )
  );
$$;
