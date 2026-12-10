
create schema if not exists asikon_private;
revoke all on schema asikon_private from public, anon;
grant usage on schema asikon_private to authenticated, service_role;
comment on schema asikon_private is 'Non-exposed Asikon authorization helpers used by public RLS wrapper functions.';

create or replace function asikon_private.has_platform_role(p_role text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null and exists (
    select 1
    from public.asikon_platform_roles r
    where r.user_id = auth.uid() and r.role = p_role
  );
$$;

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
          (c.status = 'published' and c.visibility = 'public')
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

create or replace function asikon_private.can_manage_course(p_course_id uuid)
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
      from public.asikon_course_instructors ci
      where ci.course_id = p_course_id
        and ci.user_id = auth.uid()
        and ci.role in ('owner','instructor')
    )
  );
$$;

create or replace function asikon_private.can_edit_course(p_course_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select asikon_private.has_platform_role('admin')
    or (
      asikon_private.can_manage_course(p_course_id)
      and exists (
        select 1
        from public.asikon_platform_courses c
        where c.id = p_course_id and c.status in ('draft','in_review')
      )
    );
$$;

revoke all on function asikon_private.has_platform_role(text) from public, anon;
revoke all on function asikon_private.can_view_course(uuid) from public, anon;
revoke all on function asikon_private.can_manage_course(uuid) from public, anon;
revoke all on function asikon_private.can_edit_course(uuid) from public, anon;
grant execute on function asikon_private.has_platform_role(text) to authenticated, service_role;
grant execute on function asikon_private.can_view_course(uuid) to authenticated, service_role;
grant execute on function asikon_private.can_manage_course(uuid) to authenticated, service_role;
grant execute on function asikon_private.can_edit_course(uuid) to authenticated, service_role;

create or replace function public.asikon_has_platform_role(p_role text)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select asikon_private.has_platform_role(p_role);
$$;

create or replace function public.asikon_can_view_course(p_course_id uuid)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select asikon_private.can_view_course(p_course_id);
$$;

create or replace function public.asikon_can_manage_course(p_course_id uuid)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select asikon_private.can_manage_course(p_course_id);
$$;

create or replace function public.asikon_can_edit_course(p_course_id uuid)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select asikon_private.can_edit_course(p_course_id);
$$;

revoke all on function public.asikon_has_platform_role(text) from public, anon;
revoke all on function public.asikon_can_view_course(uuid) from public, anon;
revoke all on function public.asikon_can_manage_course(uuid) from public, anon;
revoke all on function public.asikon_can_edit_course(uuid) from public, anon;
grant execute on function public.asikon_has_platform_role(text) to authenticated, service_role;
grant execute on function public.asikon_can_view_course(uuid) to authenticated, service_role;
grant execute on function public.asikon_can_manage_course(uuid) to authenticated, service_role;
grant execute on function public.asikon_can_edit_course(uuid) to authenticated, service_role;
