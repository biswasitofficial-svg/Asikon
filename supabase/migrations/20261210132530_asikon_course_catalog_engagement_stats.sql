create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.asikon_course_engagement (
  user_id uuid not null references auth.users(id) on delete cascade,
  course_id uuid not null references public.asikon_platform_courses(id) on delete cascade,
  event_type text not null check (event_type = 'course_open'),
  created_at timestamptz not null default now(),
  primary key (user_id, course_id, event_type)
);
alter table private.asikon_course_engagement enable row level security;
revoke all on private.asikon_course_engagement from public, anon, authenticated;

create table if not exists public.asikon_course_catalog_stats (
  course_id uuid primary key references public.asikon_platform_courses(id) on delete cascade,
  unique_clickers bigint not null default 0 check (unique_clickers >= 0),
  learner_count bigint not null default 0 check (learner_count >= 0),
  updated_at timestamptz not null default now()
);
alter table public.asikon_course_catalog_stats enable row level security;
revoke all on public.asikon_course_catalog_stats from public, anon;
grant select on public.asikon_course_catalog_stats to authenticated;
drop policy if exists asikon_course_catalog_stats_public_read on public.asikon_course_catalog_stats;
create policy asikon_course_catalog_stats_public_read
on public.asikon_course_catalog_stats
for select to authenticated
using (
  exists (
    select 1 from public.asikon_platform_courses c
    where c.id = course_id and c.visibility = 'public'
      and c.status in ('published','planned')
  )
);

insert into public.asikon_course_catalog_stats(course_id, learner_count)
select c.id, count(e.id)
from public.asikon_platform_courses c
left join public.asikon_course_enrollments e
  on e.course_id = c.id and e.status <> 'cancelled'
where c.visibility = 'public' and c.status in ('published','planned')
group by c.id
on conflict (course_id) do update
set learner_count = excluded.learner_count, updated_at = now();

create or replace function private.seed_course_catalog_stats()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.visibility = 'public' and new.status in ('published','planned') then
    insert into public.asikon_course_catalog_stats(course_id)
    values (new.id)
    on conflict (course_id) do nothing;
  end if;
  return new;
end;
$$;

drop trigger if exists asikon_platform_course_stats_seed on public.asikon_platform_courses;
create trigger asikon_platform_course_stats_seed
after insert on public.asikon_platform_courses
for each row execute function private.seed_course_catalog_stats();

create or replace function private.sync_course_enrollment_stats()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.status <> 'cancelled' then
      insert into public.asikon_course_catalog_stats(course_id, learner_count)
      values (new.course_id, 1)
      on conflict (course_id) do update
        set learner_count = public.asikon_course_catalog_stats.learner_count + 1,
            updated_at = now();
    end if;
    return new;
  elsif tg_op = 'UPDATE' then
    if old.status = 'cancelled' and new.status <> 'cancelled' then
      insert into public.asikon_course_catalog_stats(course_id, learner_count)
      values (new.course_id, 1)
      on conflict (course_id) do update
        set learner_count = public.asikon_course_catalog_stats.learner_count + 1,
            updated_at = now();
    elsif old.status <> 'cancelled' and new.status = 'cancelled' then
      update public.asikon_course_catalog_stats
      set learner_count = greatest(0, learner_count - 1), updated_at = now()
      where course_id = old.course_id;
    end if;
    return new;
  elsif tg_op = 'DELETE' then
    if old.status <> 'cancelled' then
      update public.asikon_course_catalog_stats
      set learner_count = greatest(0, learner_count - 1), updated_at = now()
      where course_id = old.course_id;
    end if;
    return old;
  end if;
  return null;
end;
$$;

drop trigger if exists asikon_course_enrollment_stats_sync on public.asikon_course_enrollments;
create trigger asikon_course_enrollment_stats_sync
after insert or update of status or delete on public.asikon_course_enrollments
for each row execute function private.sync_course_enrollment_stats();

create or replace function public.asikon_record_course_view(p_course_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_inserted integer := 0;
begin
  if v_user_id is null then
    raise exception 'Sign in to record course interest.';
  end if;

  if not exists (
    select 1 from public.asikon_platform_courses c
    where c.id = p_course_id
      and c.visibility = 'public'
      and c.status in ('published','planned')
  ) then
    raise exception 'Course is not available.';
  end if;

  insert into private.asikon_course_engagement(user_id, course_id, event_type)
  values (v_user_id, p_course_id, 'course_open')
  on conflict (user_id, course_id, event_type) do nothing;

  get diagnostics v_inserted = row_count;
  if v_inserted = 1 then
    insert into public.asikon_course_catalog_stats(course_id, unique_clickers)
    values (p_course_id, 1)
    on conflict (course_id) do update
      set unique_clickers = public.asikon_course_catalog_stats.unique_clickers + 1,
          updated_at = now();
    return true;
  end if;
  return false;
end;
$$;

revoke all on function public.asikon_record_course_view(uuid) from public, anon;
grant execute on function public.asikon_record_course_view(uuid) to authenticated;
