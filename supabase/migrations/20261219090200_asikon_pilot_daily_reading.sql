-- Pilot curriculum outline and one explicit reading task per study day.
-- Content review and course publication remain separate editorial actions.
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

alter table public.asikon_tasks
  add column if not exists course_resource_id uuid
  references public.asikon_learning_resources(id) on delete set null;
create index if not exists asikon_tasks_owner_reading
  on public.asikon_tasks(user_id,course_resource_id,status)
  where course_resource_id is not null;

create or replace function public.asikon_pilot_daily_reading()
returns jsonb
language plpgsql security definer set search_path=''
as $$
declare
  uid uuid := auth.uid();
  today date;
  day_key text;
  chosen record;
  task public.asikon_tasks;
begin
  if uid is null then return null; end if;
  select (now() at time zone p.timezone)::date into today
    from public.asikon_profiles p where p.id=uid;
  if today is null then return null; end if;
  day_key := 'course-reading:' || today::text;

  -- Lock a single enrolled learner/course row to serialize assignments in
  -- simultaneous Home loads. Do not assign anything for a closed course.
  perform 1 from public.asikon_course_enrollments e
  join public.asikon_platform_courses c on c.id=e.course_id
  where e.user_id=uid and e.status='active' and c.status='published'
    and c.visibility='public' and c.slug='fundamentals-of-computer-engineering'
  for update of e;
  if not found then return null; end if;

  select t.* into task from public.asikon_tasks t
    where t.user_id=uid and t.source_key=day_key;
  if not found then
    select r.id, coalesce(en.title,bn.title,nullif(r.provider,''),'Course reading') as title,
      greatest(1,least(180,coalesce(nullif(r.estimated_minutes,0),10))) as minutes
      into chosen
    from public.asikon_learning_resources r
    join public.asikon_platform_courses c on c.id=r.course_id
    join public.asikon_course_enrollments e on e.course_id=c.id and e.user_id=uid and e.status='active'
    left join public.asikon_course_topics tp on tp.id=r.topic_id and tp.course_id=c.id
    left join public.asikon_course_modules m on m.id=tp.module_id and m.course_id=c.id
    left join public.asikon_course_lessons l on l.id=r.lesson_id and l.course_id=c.id
    left join public.asikon_learning_resource_localizations en on en.resource_id=r.id and en.locale='en'
    left join public.asikon_learning_resource_localizations bn on bn.resource_id=r.id and bn.locale='bn'
    where c.slug='fundamentals-of-computer-engineering' and c.status='published' and c.visibility='public'
      and r.status='published' and r.source_url ~* '^https://'
      and not exists (
        select 1 from public.asikon_tasks t where t.user_id=uid and t.course_resource_id=r.id and t.status='completed'
      )
    order by m.sort_order nulls last,tp.sort_order nulls last,l.sort_order nulls last,r.created_at,r.id
    limit 1;
    if not found then return null; end if;
    -- Carry an unfinished reading forward rather than creating daily copies.
    update public.asikon_tasks t set due_date=today,source_key=day_key
       where t.user_id=uid and t.course_resource_id=chosen.id
         and t.source_key like 'course-reading:%' and t.status<>'completed'
         and t.id=(select t2.id from public.asikon_tasks t2
                   where t2.user_id=uid and t2.course_resource_id=chosen.id
                     and t2.source_key like 'course-reading:%' and t2.status<>'completed'
                   order by t2.created_at,t2.id limit 1)
       returning t.* into task;
    if not found then
      insert into public.asikon_tasks(user_id,title,reason,expected_outcome,minutes,due_date,source_key,course_resource_id)
        values(uid,left(chosen.title,240),'Computer Fundamentals · Daily roadmap',
          'Read the resource and mark this task done when you are ready.',chosen.minutes,today,day_key,chosen.id)
      on conflict (user_id,source_key) do nothing
      returning * into task;
      if not found then
        select t.* into task from public.asikon_tasks t where t.user_id=uid and t.source_key=day_key;
      end if;
    end if;
  end if;

  -- Return a URL only while the assignment is still in the enrolled, published pilot.
  return (select jsonb_build_object('task_id',task.id,'resource_id',r.id,'course_id',r.course_id,'url',r.source_url)
    from public.asikon_learning_resources r
    join public.asikon_platform_courses c on c.id=r.course_id
    join public.asikon_course_enrollments e on e.course_id=c.id and e.user_id=uid and e.status='active'
    where r.id=task.course_resource_id and r.status='published' and r.source_url ~* '^https://'
      and c.slug='fundamentals-of-computer-engineering' and c.status='published' and c.visibility='public');
end;
$$;

revoke all on function public.asikon_pilot_daily_reading() from public,anon;
grant execute on function public.asikon_pilot_daily_reading() to authenticated;
