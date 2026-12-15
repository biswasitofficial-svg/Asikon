-- Connect public course topics to the existing owner-scoped learning and practice model.
-- Seed a reviewed bilingual pilot curriculum but keep it planned until the app bridge is deployed.

alter table public.asikon_courses
  add column if not exists platform_course_id uuid;
alter table public.asikon_topics
  add column if not exists platform_course_id uuid,
  add column if not exists platform_topic_id uuid;
alter table public.asikon_course_topics
  add column if not exists practice_key text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname='asikon_courses_platform_course_id_fkey' and conrelid='public.asikon_courses'::regclass) then
    alter table public.asikon_courses
      add constraint asikon_courses_platform_course_id_fkey
      foreign key(platform_course_id) references public.asikon_platform_courses(id) on delete restrict;
  end if;
  if not exists (select 1 from pg_constraint where conname='asikon_courses_user_platform_course_key' and conrelid='public.asikon_courses'::regclass) then
    alter table public.asikon_courses
      add constraint asikon_courses_user_platform_course_key unique(user_id,platform_course_id);
  end if;
  if not exists (select 1 from pg_constraint where conname='asikon_courses_user_id_platform_course_key' and conrelid='public.asikon_courses'::regclass) then
    alter table public.asikon_courses
      add constraint asikon_courses_user_id_platform_course_key unique(user_id,id,platform_course_id);
  end if;
  if not exists (select 1 from pg_constraint where conname='asikon_topics_user_platform_topic_key' and conrelid='public.asikon_topics'::regclass) then
    alter table public.asikon_topics
      add constraint asikon_topics_user_platform_topic_key unique(user_id,platform_topic_id);
  end if;
  if not exists (select 1 from pg_constraint where conname='asikon_topics_platform_course_owner_fkey' and conrelid='public.asikon_topics'::regclass) then
    alter table public.asikon_topics
      add constraint asikon_topics_platform_course_owner_fkey
      foreign key(user_id,course_id,platform_course_id)
      references public.asikon_courses(user_id,id,platform_course_id) on delete cascade;
  end if;
  if not exists (select 1 from pg_constraint where conname='asikon_topics_platform_topic_course_fkey' and conrelid='public.asikon_topics'::regclass) then
    alter table public.asikon_topics
      add constraint asikon_topics_platform_topic_course_fkey
      foreign key(platform_topic_id,platform_course_id)
      references public.asikon_course_topics(id,course_id) on delete restrict;
  end if;
  if not exists (select 1 from pg_constraint where conname='asikon_topics_platform_mapping_pair_check' and conrelid='public.asikon_topics'::regclass) then
    alter table public.asikon_topics
      add constraint asikon_topics_platform_mapping_pair_check
      check ((platform_topic_id is null) = (platform_course_id is null));
  end if;
  if not exists (select 1 from pg_constraint where conname='asikon_course_topics_practice_key_check' and conrelid='public.asikon_course_topics'::regclass) then
    alter table public.asikon_course_topics
      add constraint asikon_course_topics_practice_key_check
      check (practice_key is null or practice_key in (
        'fractions','decimals','percentages','linear-equations','ratios',
        'computer-fundamentals','binary-numbers','logic-gates'
      ));
  end if;
end $$;

alter table public.asikon_topics
  drop constraint if exists asikon_topics_practice_key_check;
alter table public.asikon_topics
  add constraint asikon_topics_practice_key_check
  check (practice_key is null or practice_key in (
    'fractions','decimals','percentages','linear-equations','ratios',
    'computer-fundamentals','binary-numbers','logic-gates'
  ));

alter table public.asikon_practice_questions
  add column if not exists prompt_bn text not null default '',
  add column if not exists hint_bn text not null default '',
  add column if not exists explanation_bn text not null default '';

alter table public.asikon_attempts
  add column if not exists guided_call_id uuid,
  add column if not exists answer_source text not null default 'text';

do $$
begin
  if not exists (select 1 from pg_constraint where conname='asikon_attempts_answer_source_check' and conrelid='public.asikon_attempts'::regclass) then
    alter table public.asikon_attempts
      add constraint asikon_attempts_answer_source_check check(answer_source in ('text','voice'));
  end if;
  if not exists (select 1 from pg_constraint where conname='asikon_attempts_guided_call_fkey' and conrelid='public.asikon_attempts'::regclass) then
    alter table public.asikon_attempts
      add constraint asikon_attempts_guided_call_fkey
      foreign key(user_id,guided_call_id)
      references asikon_private.guided_calls(user_id,request_id) on delete cascade;
  end if;
end $$;
create index if not exists asikon_attempts_guided_call_idx
  on public.asikon_attempts(user_id,guided_call_id,created_at desc)
  where guided_call_id is not null;

update public.asikon_practice_questions
set prompt_bn=case id
  when 'fractions-1' then '১/২ + ১/৩ কত? সরল ভগ্নাংশে লিখুন।'
  when 'fractions-2' then '২/৩ + ১/৬ কত? সরল ভগ্নাংশে লিখুন।'
  when 'decimals-1' then '০.৩ × ০.২ কত?'
  when 'decimals-2' then '১.২ × ০.৫ কত?'
  when 'percentages-1' then '১৫০-এর ২০ শতাংশ কত?'
  when 'percentages-2' then '২০০-এর ১৫ শতাংশ কত?'
  when 'linear-1' then '২x + ৩ = ১১ হলে x কত?'
  when 'linear-2' then '৩x = ২১ হলে x কত?'
  when 'ratios-1' then '৬:৯ অনুপাতটি সরল করুন।'
  when 'ratios-2' then '১০:১৫ অনুপাতটি সরল করুন।'
  else prompt_bn end,
hint_bn=case id
  when 'fractions-1' then 'দুইটি ভগ্নাংশকে ষষ্ঠাংশে প্রকাশ করুন।'
  when 'fractions-2' then '২/৩-কে ষষ্ঠাংশে রূপান্তর করুন।'
  when 'decimals-1' then '৩ × ২ করুন, তারপর দশমিকের ঘর গুনুন।'
  when 'decimals-2' then '০.৫ দিয়ে গুণ মানে অর্ধেক নেওয়া।'
  when 'percentages-1' then '১০ শতাংশ বের করে দ্বিগুণ করুন।'
  when 'percentages-2' then '১০ শতাংশ ও ৫ শতাংশ যোগ করুন।'
  when 'linear-1' then 'প্রথমে ৩ বিয়োগ, তারপর ২ দিয়ে ভাগ করুন।'
  when 'linear-2' then 'উভয় পক্ষকে ৩ দিয়ে ভাগ করুন।'
  when 'ratios-1' then 'উভয় সংখ্যাকে ৩ দিয়ে ভাগ করুন।'
  when 'ratios-2' then 'উভয় সংখ্যাকে ৫ দিয়ে ভাগ করুন।'
  else hint_bn end,
explanation_bn=case id
  when 'fractions-1' then '১/২ = ৩/৬ এবং ১/৩ = ২/৬। যোগফল ৫/৬।'
  when 'fractions-2' then '৪/৬ + ১/৬ = ৫/৬।'
  when 'decimals-1' then '৩ × ২ = ৬। দুই ঘর দশমিক দিলে উত্তর ০.০৬।'
  when 'decimals-2' then '১.২-এর অর্ধেক ০.৬।'
  when 'percentages-1' then '১০ শতাংশ ১৫, তাই ২০ শতাংশ ৩০।'
  when 'percentages-2' then '২০ + ১০ = ৩০।'
  when 'linear-1' then '২x = ৮, তাই x = ৪।'
  when 'linear-2' then 'x = ৭।'
  when 'ratios-1' then '৬:৯ সরল করলে ২:৩।'
  when 'ratios-2' then '১০:১৫ সরল করলে ২:৩।'
  else explanation_bn end;

insert into public.asikon_practice_questions
  (id,practice_key,prompt,hint,explanation,prompt_bn,hint_bn,explanation_bn)
values
 ('computer-fundamentals-1','computer-fundamentals',
  'Which component executes program instructions?','Think of the central component that carries out instructions.','The CPU (Central Processing Unit) executes program instructions.',
  'কোন অংশটি প্রোগ্রামের নির্দেশনা কার্যকর করে?','যে প্রধান অংশটি নির্দেশনা অনুসরণ করে কাজ করে সেটি ভাবুন।','CPU বা Central Processing Unit প্রোগ্রামের নির্দেশনা কার্যকর করে।'),
 ('computer-fundamentals-2','computer-fundamentals',
  'Which memory is temporary and loses its contents when power is off?','Think of the computer memory used while programs are running.','RAM is volatile memory; its contents are lost when power is removed.',
  'বিদ্যুৎ বন্ধ হলে কোন অস্থায়ী মেমোরির তথ্য মুছে যায়?','চলমান প্রোগ্রাম ব্যবহারের সময় যে মেমোরি কাজে লাগে সেটি ভাবুন।','RAM অস্থায়ী মেমোরি; বিদ্যুৎ বন্ধ হলে এর তথ্য থাকে না।'),
 ('binary-numbers-1','binary-numbers',
  'Convert binary 1010 to decimal.','Use place values 8, 4, 2 and 1 from left to right.','1010₂ = 1×8 + 0×4 + 1×2 + 0×1 = 10₁₀.',
  'বাইনারি ১০১০-কে দশমিক সংখ্যায় রূপান্তর করুন।','বাম থেকে ডানে ৮, ৪, ২ ও ১ স্থানমান ব্যবহার করুন।','১০১০₂ = ১×৮ + ০×৪ + ১×২ + ০×১ = ১০₁₀।'),
 ('binary-numbers-2','binary-numbers',
  'What is 1 + 1 in binary?','Binary has only two digits: 0 and 1.','1 + 1 in binary is 10₂.',
  'বাইনারিতে ১ + ১ কত?','বাইনারিতে কেবল ০ ও ১ অঙ্ক ব্যবহার করা হয়।','বাইনারিতে ১ + ১ = ১০₂।'),
 ('logic-gates-1','logic-gates',
  'What is the output of an AND gate when both inputs are 1?','An AND gate outputs 1 only when both inputs are 1.','The output is 1.',
  'AND গেটের দুটি ইনপুটই ১ হলে আউটপুট কত?','AND গেট কেবল দুটি ইনপুট ১ হলে ১ দেয়।','আউটপুট ১।'),
 ('logic-gates-2','logic-gates',
  'What is the output of an OR gate when both inputs are 0?','An OR gate outputs 1 if at least one input is 1.','With both inputs 0, the output is 0.',
  'OR গেটের দুটি ইনপুটই ০ হলে আউটপুট কত?','OR গেট অন্তত একটি ইনপুট ১ হলে ১ দেয়।','দুটি ইনপুটই ০ হলে আউটপুট ০।')
on conflict(id) do update set
  practice_key=excluded.practice_key,prompt=excluded.prompt,hint=excluded.hint,
  explanation=excluded.explanation,prompt_bn=excluded.prompt_bn,
  hint_bn=excluded.hint_bn,explanation_bn=excluded.explanation_bn;

insert into asikon_private.answers(question_id,accepted) values
 ('computer-fundamentals-1',array['cpu','centralprocessingunit']),
 ('computer-fundamentals-2',array['ram','randomaccessmemory']),
 ('binary-numbers-1',array['10']),
 ('binary-numbers-2',array['10']),
 ('logic-gates-1',array['1']),
 ('logic-gates-2',array['0'])
on conflict(question_id) do update set accepted=excluded.accepted;

update public.asikon_course_localizations
set summary=case locale
      when 'en' then 'A bilingual, beginner-friendly pilot course in computer systems, binary numbers and logic gates.'
      else 'কম্পিউটার সিস্টেম, বাইনারি সংখ্যা ও লজিক গেট নিয়ে সহজ দ্বিভাষিক প্রাথমিক কোর্স।'
    end,
    description=case locale
      when 'en' then 'Build a clear foundation in computer engineering. Learn how input, processing, output and memory work together; understand binary place values and basic addition; and predict the outputs of AND and OR gates. Each topic includes a short reading, a server-scored practice question and a guided voice check-in.'
      else 'কম্পিউটার ইঞ্জিনিয়ারিংয়ের ভিত্তি পরিষ্কারভাবে শিখুন। ইনপুট, প্রসেসিং, আউটপুট ও মেমোরি কীভাবে একসঙ্গে কাজ করে, বাইনারি সংখ্যার স্থানমান ও যোগ, এবং AND ও OR গেটের আউটপুট বুঝুন। প্রতিটি টপিকে সংক্ষিপ্ত পাঠ, সার্ভার-যাচাইকৃত অনুশীলন এবং গাইডেড ভয়েস চেক-ইন রয়েছে।'
    end,
    learning_outcomes=case locale
      when 'en' then jsonb_build_array(
        'Explain the input, processing, output and storage parts of a computer system.',
        'Convert small binary numbers to decimal and perform basic binary addition.',
        'Predict the outputs of basic AND and OR logic gates.'
      )
      else jsonb_build_array(
        'কম্পিউটার সিস্টেমের ইনপুট, প্রসেসিং, আউটপুট ও স্টোরেজ অংশ ব্যাখ্যা করতে পারবেন।',
        'ছোট বাইনারি সংখ্যাকে দশমিকে রূপান্তর এবং সাধারণ বাইনারি যোগ করতে পারবেন।',
        'AND ও OR লজিক গেটের সাধারণ আউটপুট নির্ণয় করতে পারবেন।'
      )
    end,
    prerequisites='[]'::jsonb
where course_id=(select id from public.asikon_platform_courses where slug='fundamentals-of-computer-engineering');

insert into public.asikon_course_modules(course_id,slug,sort_order,is_required)
select id,'computer-engineering-foundations',1,true
from public.asikon_platform_courses
where slug='fundamentals-of-computer-engineering'
on conflict(course_id,slug) do update set sort_order=excluded.sort_order,is_required=true;

insert into public.asikon_course_module_localizations(module_id,locale,title,description,learning_objectives)
select m.id,v.locale,v.title,v.description,v.learning_objectives
from public.asikon_course_modules m
join public.asikon_platform_courses c on c.id=m.course_id
cross join (values
 ('en','Computer Engineering Foundations','Start with the building blocks used in every computer system.',
  jsonb_build_array('Identify the main computer-system components.','Understand binary representation.','Apply basic logic-gate rules.')),
 ('bn','কম্পিউটার ইঞ্জিনিয়ারিংয়ের ভিত্তি','প্রতিটি কম্পিউটার সিস্টেমে ব্যবহৃত মৌলিক ধারণা দিয়ে শুরু করুন।',
  jsonb_build_array('কম্পিউটার সিস্টেমের প্রধান অংশ চিহ্নিত করা।','বাইনারি সংখ্যা বোঝা।','মৌলিক লজিক গেটের নিয়ম প্রয়োগ করা।'))
) as v(locale,title,description,learning_objectives)
where c.slug='fundamentals-of-computer-engineering' and m.slug='computer-engineering-foundations'
on conflict(module_id,locale) do update set
  title=excluded.title,description=excluded.description,learning_objectives=excluded.learning_objectives;

with target as (
  select c.id as course_id,m.id as module_id
  from public.asikon_platform_courses c
  join public.asikon_course_modules m on m.course_id=c.id
  where c.slug='fundamentals-of-computer-engineering' and m.slug='computer-engineering-foundations'
), seed(slug,sort_order,practice_key) as (values
  ('computer-system-basics',1,'computer-fundamentals'),
  ('binary-number-system',2,'binary-numbers'),
  ('logic-gates',3,'logic-gates')
)
insert into public.asikon_course_topics(course_id,module_id,slug,sort_order,is_required,practice_key)
select target.course_id,target.module_id,seed.slug,seed.sort_order,true,seed.practice_key
from target cross join seed
on conflict(module_id,slug) do update set
  sort_order=excluded.sort_order,is_required=true,practice_key=excluded.practice_key;

insert into public.asikon_course_topic_localizations(topic_id,locale,title,description)
select t.id,v.locale,v.title,v.description
from public.asikon_course_topics t
join public.asikon_platform_courses c on c.id=t.course_id
cross join (values
 ('computer-system-basics','en','Computer System Basics','Explore input, processing, output and storage using a familiar everyday computer.'),
 ('computer-system-basics','bn','কম্পিউটার সিস্টেমের মৌলিক ধারণা','দৈনন্দিন কম্পিউটারের উদাহরণ দিয়ে ইনপুট, প্রসেসিং, আউটপুট ও স্টোরেজ বুঝুন।'),
 ('binary-number-system','en','Binary Number System','Learn why computers use 0 and 1, how place values work, and how simple binary addition works.'),
 ('binary-number-system','bn','বাইনারি সংখ্যা পদ্ধতি','কম্পিউটার কেন ০ ও ১ ব্যবহার করে, স্থানমান কীভাবে কাজ করে এবং সাধারণ বাইনারি যোগ শিখুন।'),
 ('logic-gates','en','Logic Gates','Understand how AND and OR gates combine two binary inputs to produce an output.'),
 ('logic-gates','bn','লজিক গেট','AND ও OR গেট কীভাবে দুটি বাইনারি ইনপুট থেকে আউটপুট তৈরি করে তা বুঝুন।')
) as v(slug,locale,title,description)
where c.slug='fundamentals-of-computer-engineering' and t.slug=v.slug
on conflict(topic_id,locale) do update set title=excluded.title,description=excluded.description;

with topics as (
  select t.id as topic_id,t.course_id,t.slug
  from public.asikon_course_topics t
  join public.asikon_platform_courses c on c.id=t.course_id
  where c.slug='fundamentals-of-computer-engineering'
), seed(topic_slug,lesson_slug,sort_order,estimated_minutes) as (values
  ('computer-system-basics','from-input-to-output',1,10),
  ('binary-number-system','read-binary-numbers',1,12),
  ('logic-gates','basic-logic-gates',1,12)
)
insert into public.asikon_course_lessons(course_id,topic_id,slug,lesson_type,sort_order,estimated_minutes,is_required)
select topics.course_id,topics.topic_id,seed.lesson_slug,'reading',seed.sort_order,seed.estimated_minutes,true
from topics join seed on seed.topic_slug=topics.slug
on conflict(topic_id,slug) do update set
  lesson_type='reading',sort_order=excluded.sort_order,
  estimated_minutes=excluded.estimated_minutes,is_required=true;

insert into public.asikon_course_lesson_localizations(lesson_id,locale,title,instructions,content,expected_outcome)
select l.id,v.locale,v.title,v.instructions,v.content,v.expected_outcome
from public.asikon_course_lessons l
join public.asikon_course_topics t on t.id=l.topic_id
join public.asikon_platform_courses c on c.id=t.course_id
cross join (values
 ('from-input-to-output','en','From Input to Output',
  'Read the example and identify each stage before opening the practice question.',
  'A computer system takes input, processes it using the CPU, produces output and may store data. Example: when you type a letter, the keyboard sends input; the CPU and software process it; the screen shows output; and the file can be saved to storage.',
  'Name the input, processing, output and storage parts in one everyday example.'),
 ('from-input-to-output','bn','ইনপুট থেকে আউটপুট',
  'উদাহরণটি পড়ে অনুশীলনের আগে প্রতিটি ধাপ চিহ্নিত করুন।',
  'কম্পিউটার ইনপুট নেয়, CPU দিয়ে তা প্রক্রিয়া করে, আউটপুট দেখায় এবং প্রয়োজন হলে তথ্য সংরক্ষণ করে। যেমন, আপনি একটি অক্ষর টাইপ করলে কিবোর্ড ইনপুট পাঠায়; CPU ও সফটওয়্যার তা প্রক্রিয়া করে; স্ক্রিনে আউটপুট দেখা যায়; ফাইলটি স্টোরেজে রাখা যায়।',
  'দৈনন্দিন একটি উদাহরণে ইনপুট, প্রসেসিং, আউটপুট ও স্টোরেজ চিহ্নিত করুন।'),
 ('read-binary-numbers','en','Read Binary Numbers',
  'Work through the place-value example, then answer the two practice questions.',
  'Binary uses only 0 and 1. From right to left, the place values are 1, 2, 4, 8 and so on. Therefore 1010₂ means 1×8 + 0×4 + 1×2 + 0×1 = 10₁₀. In binary addition, 1 + 1 produces 10₂.',
  'Convert 1010₂ to decimal and explain why 1 + 1 is 10₂.'),
 ('read-binary-numbers','bn','বাইনারি সংখ্যা পড়া',
  'স্থানমানের উদাহরণটি বুঝুন, তারপর দুটি অনুশীলন প্রশ্নের উত্তর দিন।',
  'বাইনারি পদ্ধতিতে কেবল ০ ও ১ থাকে। ডান দিক থেকে স্থানমান ১, ২, ৪, ৮ এভাবে বাড়ে। তাই ১০১০₂ = ১×৮ + ০×৪ + ১×২ + ০×১ = ১০₁₀। বাইনারি যোগে ১ + ১ হলে ফল ১০₂ হয়।',
  '১০১০₂-কে দশমিকে রূপান্তর করুন এবং ১ + ১ কেন ১০₂ হয় ব্যাখ্যা করুন।'),
 ('basic-logic-gates','en','Three Basic Logic Gates',
  'Use the input/output rules to predict each gate result.',
  'An AND gate gives 1 only when both inputs are 1. An OR gate gives 1 when at least one input is 1. A NOT gate reverses a single input: NOT 0 = 1 and NOT 1 = 0. Try the AND and OR questions in guided practice.',
  'Predict the output of AND and OR gates for simple binary inputs.'),
 ('basic-logic-gates','bn','তিনটি মৌলিক লজিক গেট',
  'প্রতিটি গেটের ইনপুট ও আউটপুটের নিয়ম ব্যবহার করে ফল নির্ণয় করুন।',
  'AND গেটের দুটি ইনপুটই ১ হলে আউটপুট ১ হয়। OR গেটের অন্তত একটি ইনপুট ১ হলে আউটপুট ১ হয়। NOT গেট একটি ইনপুট উল্টে দেয়: NOT ০ = ১ এবং NOT ১ = ০। গাইডেড অনুশীলনে AND ও OR প্রশ্নের উত্তর দিন।',
  'সহজ বাইনারি ইনপুটের জন্য AND ও OR গেটের আউটপুট নির্ণয় করুন।')
) as v(lesson_slug,locale,title,instructions,content,expected_outcome)
where c.slug='fundamentals-of-computer-engineering' and l.slug=v.lesson_slug
on conflict(lesson_id,locale) do update set
  title=excluded.title,instructions=excluded.instructions,
  content=excluded.content,expected_outcome=excluded.expected_outcome;

update public.asikon_platform_courses
set estimated_minutes=90
where slug='fundamentals-of-computer-engineering';

-- Course enrollment creates owner-scoped personal course/topic rows so the
-- existing MCQ, daily-plan and guided-voice services share the same topic IDs.
create function public.asikon_sync_course_learning(p_course_id uuid,p_locale text default 'en')
returns table(personal_course_id uuid,personal_topic_id uuid,platform_topic_id uuid,practice_key text)
language plpgsql security definer set search_path='' as $$
declare
  owner_id uuid := auth.uid();
  course_title text;
  personal_id uuid;
  item record;
  topic_id uuid;
begin
  if owner_id is null then raise exception 'Sign in required'; end if;
  if coalesce(p_locale,'') not in ('en','bn') then raise exception 'Invalid course language'; end if;
  if not exists(
    select 1 from public.asikon_course_enrollments e
    join public.asikon_platform_courses c on c.id=e.course_id
    where e.user_id=owner_id and e.course_id=p_course_id
      and e.status in ('active','completed')
      and c.status='published' and c.visibility='public'
  ) then raise exception 'Course enrollment required'; end if;

  select coalesce(
    (select l.title from public.asikon_course_localizations l where l.course_id=c.id and l.locale=p_locale),
    (select l.title from public.asikon_course_localizations l where l.course_id=c.id and l.locale='en'),
    c.slug
  ) into course_title
  from public.asikon_platform_courses c where c.id=p_course_id;
  if course_title is null then raise exception 'Course unavailable'; end if;

  insert into public.asikon_courses(user_id,title,priority,platform_course_id)
    values(owner_id,course_title,1,p_course_id)
    on conflict(user_id,platform_course_id) do update set title=excluded.title
    returning id into personal_id;

  for item in
    select t.id as platform_topic_id,
      coalesce(localized.title,t.slug) as title,
      t.practice_key
    from public.asikon_course_topics t
    join public.asikon_course_modules m on m.id=t.module_id and m.course_id=t.course_id
    left join public.asikon_course_topic_localizations localized
      on localized.topic_id=t.id and localized.locale=p_locale
    where t.course_id=p_course_id
    order by m.sort_order,t.sort_order,t.id
  loop
    insert into public.asikon_topics(user_id,course_id,title,practice_key,platform_course_id,platform_topic_id)
      values(owner_id,personal_id,item.title,item.practice_key,p_course_id,item.platform_topic_id)
      on conflict(user_id,platform_topic_id) do update set
        course_id=excluded.course_id,title=excluded.title,practice_key=excluded.practice_key,
        platform_course_id=excluded.platform_course_id
      returning id into topic_id;
    personal_course_id:=personal_id;
    personal_topic_id:=topic_id;
    platform_topic_id:=item.platform_topic_id;
    practice_key:=item.practice_key;
    return next;
  end loop;
end $$;
revoke all on function public.asikon_sync_course_learning(uuid,text) from public,anon;
grant execute on function public.asikon_sync_course_learning(uuid,text) to authenticated;

-- The Home voice dialog needs the same owner-scoped topic and practice context
-- as Learning; Home previously returned only the summary RPC.
create or replace function public.asikon_generate_daily_plan()
returns setof public.asikon_tasks
language plpgsql security definer set search_path='' as $$
declare
  p public.asikon_profiles;
  d date;
  t record;
  remaining integer;
  n integer;
  duration integer;
  created_task uuid;
begin
  select * into strict p from public.asikon_profiles where id=auth.uid();
  d=(now() at time zone p.timezone)::date;
  perform pg_advisory_xact_lock(hashtextextended('asikon:'||auth.uid()::text,0));
  select count(*),p.daily_minutes-coalesce(sum(minutes),0)
    into n,remaining
    from public.asikon_tasks
    where user_id=auth.uid() and due_date<=d and status<>'completed';
  for t in
    select topic.*,last_answer.correct
    from public.asikon_topics topic
    join public.asikon_courses c on c.id=topic.course_id
    left join lateral(
      select correct from public.asikon_attempts a
      where a.topic_id=topic.id and a.user_id=auth.uid()
      order by created_at desc limit 1
    ) last_answer on true
    where topic.user_id=auth.uid()
      and not exists(
        select 1 from public.asikon_tasks task
        where task.user_id=auth.uid() and task.topic_id=topic.id and task.status<>'completed'
      )
    order by (last_answer.correct=false) desc nulls last,c.priority desc,topic.created_at
  loop
    exit when n>=3 or remaining<5;
    duration=least(15,remaining);
    insert into public.asikon_tasks(user_id,topic_id,title,reason,expected_outcome,minutes,due_date,source_key)
    values(
      auth.uid(),t.id,'Review '||t.title,
      case when t.correct=false then 'Your latest practice answer needs another look.' else 'This topic is part of your selected course.' end,
      case when t.practice_key is not null then 'Explain the idea and complete a practice question.' else 'Write a short explanation and discuss a question in your check-in.' end,
      duration,d,'plan:'||d||':'||t.id
    )
    on conflict do nothing
    returning id into created_task;
    if found then
      remaining=remaining-duration;
      n=n+1;
    end if;
  end loop;
  if n>0 then
    insert into public.asikon_daily_plans values(auth.uid(),d,now()) on conflict do nothing;
  end if;
  return query select * from public.asikon_tasks
    where user_id=auth.uid() and due_date<=d and status<>'completed'
    order by due_date,created_at;
end $$;

-- A voice-scored attempt is linked to its exact call. The transcript is used
-- transiently for scoring but is not retained in the attempt record.
drop function public.asikon_submit_practice(uuid,uuid,text,text);
create function public.asikon_submit_practice(
  p_request uuid,p_topic uuid,p_question text,p_answer text,p_call uuid default null
) returns public.asikon_attempts
language plpgsql security definer set search_path='' as $$
declare
  a public.asikon_attempts;
  matches boolean;
  stored_answer text;
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  if length(trim(p_answer)) not between 1 and 300 then raise exception 'Answer must contain 1 to 300 characters'; end if;
  perform 1 from public.asikon_topics t
    join public.asikon_practice_questions q on q.practice_key=t.practice_key
    where t.id=p_topic and t.user_id=auth.uid() and q.id=p_question;
  if not found then raise exception 'Practice topic or question unavailable'; end if;
  if p_call is not null and not exists(
    select 1 from asikon_private.guided_calls c
    where c.user_id=auth.uid() and c.request_id=p_call
      and c.started_at>now()-interval '15 minutes'
  ) then raise exception 'Guided call unavailable'; end if;
  select regexp_replace(lower(trim(p_answer)),'\s','','g')=any(accepted)
    into matches from asikon_private.answers where question_id=p_question;
  stored_answer=case when p_call is null then trim(p_answer) else '[voice answer not retained]' end;
  insert into public.asikon_attempts(id,user_id,topic_id,question_id,answer,correct,guided_call_id,answer_source)
    values(p_request,auth.uid(),p_topic,p_question,stored_answer,matches,p_call,case when p_call is null then 'text' else 'voice' end)
    on conflict(id) do nothing;
  select * into a from public.asikon_attempts where id=p_request and user_id=auth.uid();
  if a.id is null or a.topic_id<>p_topic or a.question_id<>p_question
    or a.guided_call_id is distinct from p_call or a.correct is distinct from matches
    or (p_call is null and a.answer<>trim(p_answer))
  then raise exception 'Request conflict'; end if;
  insert into public.asikon_activity_events(user_id,kind,source_key)
    values(auth.uid(),'practice','attempt:'||p_request) on conflict do nothing;
  return a;
end $$;
revoke all on function public.asikon_submit_practice(uuid,uuid,text,text,uuid) from public,anon;
grant execute on function public.asikon_submit_practice(uuid,uuid,text,text,uuid) to authenticated;

-- Next-day work is derived from the database-verified voice attempt, not from
-- a client-supplied correctness flag or an unverified transcript.
create or replace function public.asikon_save_guided_review(p_call uuid,p_topic uuid,p_content text,p_task text)
returns void language plpgsql security definer set search_path='' as $$
declare
  study_day date;
  call_started timestamptz;
  owner_id uuid := auth.uid();
  topic_title text;
  attempt_correct boolean;
  has_attempt boolean := false;
  task_title text;
  task_reason text;
  task_outcome text;
begin
  select c.started_at,(c.started_at at time zone p.timezone)::date
    into call_started,study_day
    from asikon_private.guided_calls c
    join public.asikon_profiles p on p.id=c.user_id
    where c.user_id=owner_id and c.request_id=p_call;
  if not found or study_day is null then raise exception 'Call unavailable'; end if;
  if p_topic is not null then
    select title into topic_title from public.asikon_topics where id=p_topic and user_id=owner_id;
    if not found then raise exception 'Topic unavailable'; end if;
    select a.correct into attempt_correct
      from public.asikon_attempts a
      where a.user_id=owner_id and a.topic_id=p_topic and a.guided_call_id=p_call
      order by a.created_at desc limit 1;
    has_attempt := found;
  else
    topic_title := 'your selected topic';
  end if;

  if has_attempt and attempt_correct then
    task_title := coalesce(nullif(trim(p_task),''),'Apply '||topic_title||' in a new example');
    task_reason := 'Your latest spoken answer was verified as correct.';
    task_outcome := 'Explain your method without a hint and solve one new example.';
  elsif has_attempt then
    task_title := coalesce(nullif(trim(p_task),''),'Review '||topic_title||' and retry one question');
    task_reason := 'Your latest spoken answer was checked and needs another attempt.';
    task_outcome := 'Review the hint, correct the misunderstanding and answer the question again.';
  else
    task_title := coalesce(nullif(trim(p_task),''),'Practise '||topic_title||' before your next check-in');
    task_reason := 'No server-scored spoken answer was recorded during this call.';
    task_outcome := 'Complete one server-scored practice question and explain your reasoning.';
  end if;

  insert into public.asikon_notes(user_id,topic_id,source_key,content)
    values(owner_id,p_topic,'guided-'||study_day,p_content)
    on conflict(user_id,source_key) do update set content=excluded.content,topic_id=excluded.topic_id;

  if p_topic is not null or nullif(trim(p_task),'') is not null then
    insert into public.asikon_tasks(user_id,topic_id,source_key,title,reason,expected_outcome,minutes,due_date)
      values(owner_id,p_topic,'guided-'||p_call,task_title,task_reason,task_outcome,10,study_day+1)
      on conflict(user_id,source_key) do nothing;
  end if;
end $$;
revoke all on function public.asikon_save_guided_review(uuid,uuid,text,text) from public,anon;
grant execute on function public.asikon_save_guided_review(uuid,uuid,text,text) to authenticated;
