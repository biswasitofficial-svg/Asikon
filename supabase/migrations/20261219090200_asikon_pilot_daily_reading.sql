-- Add only an outline for the existing planned pilot. Do not publish resources.
insert into public.asikon_course_modules(course_id,slug,sort_order)
select c.id, 'unit-' || lpad(u.n::text,2,'0'),u.n
from public.asikon_platform_courses c cross join generate_series(1,10) u(n)
where c.slug='fundamentals-of-computer-engineering' and c.status='planned'
on conflict (course_id,slug) do nothing;
with titles(n,en,bn) as (values
 (1,'Introduction to computers','কম্পিউটারের পরিচিতি'),
 (2,'Computer hardware and architecture','কম্পিউটার হার্ডওয়্যার ও গঠন'),
 (3,'Software and operating systems','সফটওয়্যার ও অপারেটিং সিস্টেম'),
 (4,'Data representation and digital logic','ডেটা উপস্থাপন ও ডিজিটাল লজিক'),
 (5,'Computer use and productivity','কম্পিউটার ব্যবহার ও প্রোডাক্টিভিটি'),
 (6,'Internet, web and cloud','ইন্টারনেট, ওয়েব ও ক্লাউড'),
 (7,'Computer networks','কম্পিউটার নেটওয়ার্ক'),
 (8,'Cyber safety, privacy and maintenance','সাইবার নিরাপত্তা, গোপনীয়তা ও রক্ষণাবেক্ষণ'),
 (9,'Algorithms, programming and databases','অ্যালগরিদম, প্রোগ্রামিং ও ডেটাবেস'),
 (10,'Practical work and final project','ব্যবহারিক কাজ ও সমাপনী প্রজেক্ট')
)
insert into public.asikon_course_module_localizations(module_id,locale,title)
select m.id,lang.locale,lang.title
from public.asikon_platform_courses c
join public.asikon_course_modules m on m.course_id=c.id
join titles t on m.slug='unit-' || lpad(t.n::text,2,'0')
cross join lateral (values ('en',t.en),('bn',t.bn)) lang(locale,title)
where c.slug='fundamentals-of-computer-engineering' and c.status='planned'
on conflict (module_id,locale) do nothing;

-- Staff define page ranges and duration for PDFs; no estimated pages are invented.
create table if not exists public.asikon_pilot_reading_parts (
  id uuid primary key default gen_random_uuid(),
  resource_id uuid not null references public.asikon_learning_resources(id) on delete cascade,
  sort_order integer not null check(sort_order>0),
  title text not null check(char_length(trim(title)) between 1 and 160),
  minutes integer not null check(minutes between 1 and 180),
  page_from integer not null check(page_from>0),
  page_to integer not null check(page_to>=page_from),
  unique(resource_id,sort_order)
);
alter table public.asikon_pilot_reading_parts enable row level security;
revoke all on public.asikon_pilot_reading_parts from public,anon,authenticated;
grant select,insert,update,delete on public.asikon_pilot_reading_parts to service_role;

alter table public.asikon_profiles add column if not exists pilot_study_days integer
  check(pilot_study_days between 1 and 365);
alter table public.asikon_tasks
  add column if not exists course_resource_id uuid references public.asikon_learning_resources(id) on delete set null,
  add column if not exists course_reading_part_id uuid references public.asikon_pilot_reading_parts(id) on delete set null,
  add column if not exists course_reading_position integer check(course_reading_position between 1 and 6);
create index if not exists asikon_tasks_owner_reading on public.asikon_tasks(user_id,course_resource_id,status)
  where course_resource_id is not null;

create or replace function public.asikon_pilot_daily_reading()
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  uid uuid := auth.uid();
  today date;
  day_prefix text;
  budget integer;
  goal_days integer;
  goal_start date;
  study_zone text;
  enrolled_course uuid;
  chosen record;
  position integer := 0;
begin
  if uid is null then return '[]'::jsonb; end if;
  select (now() at time zone p.timezone)::date,p.daily_minutes,p.pilot_study_days,p.timezone into today,budget,goal_days,study_zone
    from public.asikon_profiles p where p.id=uid;
  if today is null then return '[]'::jsonb; end if;
  day_prefix := 'course-reading:' || today::text || ':';

  -- Serialize simultaneous Home loads on the learner's enrollment row.
  select e.course_id,(e.created_at at time zone study_zone)::date into enrolled_course,goal_start from public.asikon_course_enrollments e
    join public.asikon_platform_courses c on c.id=e.course_id
    where e.user_id=uid and e.status='active' and c.status='published'
      and c.visibility='public' and c.slug='fundamentals-of-computer-engineering'
    for update of e;
  if enrolled_course is null then return '[]'::jsonb; end if;

  if not exists(select 1 from public.asikon_tasks t where t.user_id=uid and t.source_key like day_prefix || '%') then
    if goal_days is not null and goal_start is not null and today>=goal_start+goal_days then return '[]'::jsonb; end if;

    -- The timetable shares the learner's minutes with other items already due today.
    select budget-coalesce(sum(t.minutes),0)::integer into budget from public.asikon_tasks t
      where t.user_id=uid and t.due_date=today and t.course_reading_position is null;
    for chosen in
      select r.id,part.id as part_id,part.page_from,part.page_to,
        coalesce(part.title,en.title,bn.title,nullif(r.provider,''),'Course reading') as title,
        coalesce(part.minutes,r.estimated_minutes) as minutes
      from public.asikon_learning_resources r
      left join public.asikon_course_topics tp on tp.id=r.topic_id and tp.course_id=enrolled_course
      left join public.asikon_course_modules m on m.id=tp.module_id and m.course_id=enrolled_course
      left join public.asikon_course_lessons l on l.id=r.lesson_id and l.course_id=enrolled_course
      left join public.asikon_learning_resource_localizations en on en.resource_id=r.id and en.locale='en'
      left join public.asikon_learning_resource_localizations bn on bn.resource_id=r.id and bn.locale='bn'
      left join public.asikon_pilot_reading_parts part on part.resource_id=r.id
      where r.course_id=enrolled_course and r.status='published' and r.source_url ~* '^https://'
        and (part.id is not null or (r.resource_type <> 'pdf' and r.source_url !~* '\.pdf($|[?#])'
          and r.estimated_minutes between 1 and 180))
        and not exists (
          select 1 from public.asikon_tasks t where t.user_id=uid and t.course_resource_id=r.id and t.status='completed'
            and t.course_reading_part_id is not distinct from part.id
        )
      order by m.sort_order nulls last,tp.sort_order nulls last,l.sort_order nulls last,r.created_at,r.id,part.sort_order
    loop
      exit when position>=6 or chosen.minutes>budget;
      position := position+1;
      update public.asikon_tasks t
        set due_date=today,source_key=day_prefix||position,course_reading_position=position
        where t.id=(select old.id from public.asikon_tasks old
          where old.user_id=uid and old.course_resource_id=chosen.id
            and old.course_reading_part_id is not distinct from chosen.part_id
            and old.course_reading_position is not null and old.status<>'completed'
          order by old.created_at,old.id limit 1);
      if not found then
        insert into public.asikon_tasks(user_id,title,reason,expected_outcome,minutes,due_date,source_key,
          course_resource_id,course_reading_part_id,course_reading_position)
        values(uid,left(chosen.title,240),'Computer Fundamentals · Daily roadmap',
          case when chosen.page_from=chosen.page_to then 'Read page '||chosen.page_from
               when chosen.page_from is not null then 'Read pages '||chosen.page_from||'–'||chosen.page_to
               else 'Read the resource, then mark this task done.' end,
          chosen.minutes,today,day_prefix||position,chosen.id,chosen.part_id,position)
        on conflict (user_id,source_key) do nothing;
      end if;
      budget := budget-chosen.minutes;
    end loop;
  end if;

  return coalesce((select jsonb_agg(jsonb_build_object(
      'task_id',t.id,'resource_id',r.id,'course_id',r.course_id,'url',r.source_url,
      'position',t.course_reading_position,'page_from',part.page_from,'page_to',part.page_to)
      order by t.course_reading_position)
    from public.asikon_tasks t
    join public.asikon_learning_resources r on r.id=t.course_resource_id and r.course_id=enrolled_course
    left join public.asikon_pilot_reading_parts part on part.id=t.course_reading_part_id
    where t.user_id=uid and t.source_key like day_prefix || '%'
      and r.status='published' and r.source_url ~* '^https://'),'[]'::jsonb);
end;
$$;

-- A call sees only that learner's pilot reading completed on the local study day.
create or replace function public.asikon_pilot_completed_readings()
returns jsonb language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('title', q.title,'page_from',q.page_from,'page_to',q.page_to)
    order by q.course_reading_position),'[]'::jsonb)
  from (
    select t.title,part.page_from,part.page_to,t.course_reading_position
    from public.asikon_tasks t
    join public.asikon_profiles p on p.id=t.user_id
    join public.asikon_learning_resources r on r.id=t.course_resource_id and r.status='published'
    join public.asikon_course_enrollments e on e.course_id=r.course_id and e.user_id=t.user_id and e.status in ('active','completed')
    join public.asikon_platform_courses c on c.id=r.course_id and c.slug='fundamentals-of-computer-engineering'
      and c.status='published' and c.visibility='public'
    left join public.asikon_pilot_reading_parts part on part.id=t.course_reading_part_id
    where t.user_id=auth.uid() and t.status='completed' and t.course_reading_position is not null
      and (t.completed_at at time zone p.timezone)::date=(now() at time zone p.timezone)::date
    order by t.course_reading_position,t.completed_at,t.id limit 6
  ) q
$$;

revoke all on function public.asikon_pilot_daily_reading() from public,anon;
grant execute on function public.asikon_pilot_daily_reading() to authenticated;
revoke all on function public.asikon_pilot_completed_readings() from public,anon;
grant execute on function public.asikon_pilot_completed_readings() to authenticated;

-- Complete only the first visible reading assigned today.
create or replace function public.asikon_complete_pilot_reading(p_id uuid)
returns public.asikon_tasks language plpgsql security definer set search_path='' as $$
declare
  uid uuid := auth.uid();
  today date;
  enrolled_course uuid;
  current_task uuid;
  prior public.asikon_tasks;
begin
  select (now() at time zone p.timezone)::date into today from public.asikon_profiles p where p.id=uid;
  select e.course_id into enrolled_course from public.asikon_course_enrollments e
    join public.asikon_platform_courses c on c.id=e.course_id
    where e.user_id=uid and e.status='active' and c.status='published'
      and c.visibility='public' and c.slug='fundamentals-of-computer-engineering'
    for update of e;
  if today is null or enrolled_course is null then raise exception 'Reading task unavailable'; end if;
  select t.* into prior from public.asikon_tasks t
    where t.user_id=uid and t.id=p_id and t.due_date=today
      and t.course_reading_position is not null and t.status='completed';
  if found then return prior; end if;
  select t.id into current_task
    from public.asikon_tasks t
    join public.asikon_learning_resources r on r.id=t.course_resource_id and r.course_id=enrolled_course and r.status='published'
    where t.user_id=uid and t.due_date=today and t.course_reading_position is not null and t.status<>'completed'
    order by t.course_reading_position,t.created_at,t.id limit 1;
  if current_task is distinct from p_id or current_task is null then raise exception 'Finish the current reading first'; end if;
  return public.asikon_change_task(p_id,'completed',null);
end;
$$;
revoke all on function public.asikon_complete_pilot_reading(uuid) from public,anon;
grant execute on function public.asikon_complete_pilot_reading(uuid) to authenticated;
