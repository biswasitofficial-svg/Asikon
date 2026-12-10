drop function if exists public.asikon_record_course_view(uuid);
drop function if exists public.asikon_get_course_catalog_stats();
drop table if exists private.asikon_course_engagement;

create table if not exists public.asikon_course_engagement (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  course_id uuid not null references public.asikon_platform_courses(id) on delete cascade,
  event_type text not null check (event_type = 'course_open'),
  created_at timestamptz not null default now(),
  primary key (user_id, course_id, event_type)
);
alter table public.asikon_course_engagement enable row level security;
revoke all on public.asikon_course_engagement from public, anon, authenticated;
grant insert on public.asikon_course_engagement to authenticated;

drop policy if exists asikon_course_engagement_insert_own on public.asikon_course_engagement;
create policy asikon_course_engagement_insert_own
on public.asikon_course_engagement
for insert to authenticated
with check (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.asikon_platform_courses c
    where c.id = course_id and c.visibility = 'public'
      and c.status in ('published','planned')
  )
);

grant select on public.asikon_course_catalog_stats to authenticated;

create or replace function private.increment_course_view_stat()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.asikon_course_catalog_stats(course_id, unique_clickers)
  values (new.course_id, 1)
  on conflict (course_id) do update
    set unique_clickers = public.asikon_course_catalog_stats.unique_clickers + 1,
        updated_at = now();
  return new;
end;
$$;
revoke all on function private.increment_course_view_stat() from public, anon, authenticated;

drop trigger if exists asikon_course_engagement_count_view on public.asikon_course_engagement;
create trigger asikon_course_engagement_count_view
after insert on public.asikon_course_engagement
for each row execute function private.increment_course_view_stat();
