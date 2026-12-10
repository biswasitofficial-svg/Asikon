create or replace function public.asikon_get_course_catalog_stats()
returns table(course_id uuid, unique_clickers bigint, learner_count bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Sign in to view course statistics.';
  end if;
  return query
  select s.course_id, s.unique_clickers, s.learner_count
  from public.asikon_course_catalog_stats s
  join public.asikon_platform_courses c on c.id = s.course_id
  where c.visibility = 'public' and c.status in ('published','planned');
end;
$$;

revoke all on function public.asikon_get_course_catalog_stats() from public, anon;
grant execute on function public.asikon_get_course_catalog_stats() to authenticated;
revoke all on public.asikon_course_catalog_stats from public, anon, authenticated;
