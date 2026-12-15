-- Publish the pilot only after the bilingual curriculum and all three lesson paths exist.
do $$
declare
  target_course uuid;
  topic_count integer;
  lesson_count integer;
  en_count integer;
  bn_count integer;
  topic_locale_count integer;
  lesson_locale_count integer;
  practice_count integer;
begin
  select id into target_course
  from public.asikon_platform_courses
  where slug='fundamentals-of-computer-engineering';
  if target_course is null then raise exception 'Fundamentals of Computer Engineering pilot course is missing'; end if;

  select count(*) into topic_count
  from public.asikon_course_topics where course_id=target_course;
  select count(*) into lesson_count
  from public.asikon_course_lessons where course_id=target_course;
  select count(*) into en_count
  from public.asikon_course_localizations where course_id=target_course and locale='en';
  select count(*) into bn_count
  from public.asikon_course_localizations where course_id=target_course and locale='bn';
  select count(*) into topic_locale_count
  from public.asikon_course_topic_localizations l
  join public.asikon_course_topics t on t.id=l.topic_id
  where t.course_id=target_course;
  select count(*) into lesson_locale_count
  from public.asikon_course_lesson_localizations l
  join public.asikon_course_lessons lesson on lesson.id=l.lesson_id
  where lesson.course_id=target_course;
  select count(*) into practice_count
  from public.asikon_practice_questions
  where id in ('computer-fundamentals-1','computer-fundamentals-2','binary-numbers-1','binary-numbers-2','logic-gates-1','logic-gates-2');

  if topic_count<3 or lesson_count<3 or en_count<>1 or bn_count<>1
    or topic_locale_count<6 or lesson_locale_count<6 or practice_count<6 then
    raise exception 'Pilot curriculum is incomplete; course remains unpublished';
  end if;

  update public.asikon_platform_courses
  set status='published',
      visibility='public',
      published_at=coalesce(published_at,now()),
      estimated_minutes=90,
      regular_price_paisa=0,
      offer_price_paisa=null,
      offer_active=false
  where id=target_course;
end $$;
