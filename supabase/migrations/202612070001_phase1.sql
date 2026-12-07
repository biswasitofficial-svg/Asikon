-- Phase 1 application records. Apply to a new dedicated Supabase project.
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  institution text not null default '', department text not null default '',
  programme text not null default '', semester text not null default '',
  timezone text not null default 'Asia/Dhaka',
  daily_minutes integer not null default 30 check (daily_minutes between 10 and 180),
  checkin_time time not null default '19:00', reminder_enabled boolean not null default false,
  consent_at timestamptz not null default now(), consent_version text not null default 'phase1-1',
  research_consent boolean not null default false,
  created_at timestamptz not null default now()
);
create table public.courses (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade,
  title text not null check (char_length(title) between 1 and 120), priority integer not null default 1 check(priority between 1 and 3),
  created_at timestamptz not null default now(), unique(user_id,id)
);
create table public.topics (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade,
  course_id uuid not null, title text not null check(char_length(title) between 1 and 120),
  practice_key text check(practice_key in ('fractions','decimals','percentages','linear-equations','ratios')),
  created_at timestamptz not null default now(), unique(user_id,id),
  foreign key(user_id,course_id) references public.courses(user_id,id) on delete cascade
);
create table public.tasks (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade,
  topic_id uuid, title text not null check(char_length(title) between 1 and 240),
  reason text not null, expected_outcome text not null,
  minutes integer not null check(minutes between 1 and 180), due_date date not null,
  status text not null default 'planned' check(status in ('planned','started','completed')),
  source_key text, created_at timestamptz not null default now(), completed_at timestamptz,
  unique(user_id,source_key), unique(user_id,id),
  foreign key(user_id,topic_id) references public.topics(user_id,id)
);
create table public.practice_questions (
  id text primary key, practice_key text not null, prompt text not null, hint text not null,
  explanation text not null
);
-- Accepted answers are private to database functions.
create schema if not exists private;
revoke all on schema private from public,anon,authenticated;
create table private.answers(question_id text primary key references public.practice_questions(id), accepted text[] not null);
insert into public.practice_questions values
 ('fractions-1','fractions','What is 1/2 + 1/3? Give a reduced fraction.','Rewrite both fractions in sixths.','1/2 = 3/6 and 1/3 = 2/6. Their sum is 5/6.'),
 ('fractions-2','fractions','What is 2/3 + 1/6? Give a reduced fraction.','Convert 2/3 into sixths.','4/6 + 1/6 = 5/6.'),
 ('decimals-1','decimals','What is 0.3 × 0.2?','Multiply 3 by 2, then count decimal places.','3 × 2 = 6. Two decimal places give 0.06.'),
 ('decimals-2','decimals','What is 1.2 × 0.5?','Multiplying by 0.5 means taking half.','Half of 1.2 is 0.6.'),
 ('percentages-1','percentages','What is 20% of 150?','Find 10% and double it.','10% is 15, so 20% is 30.'),
 ('percentages-2','percentages','What is 15% of 200?','Add 10% and 5%.','20 + 10 = 30.'),
 ('linear-1','linear-equations','Solve for x: 2x + 3 = 11.','Subtract 3, then divide by 2.','2x = 8, so x = 4.'),
 ('linear-2','linear-equations','Solve for x: 3x = 21.','Divide both sides by 3.','x = 7.'),
 ('ratios-1','ratios','Simplify 6:9.','Divide both terms by 3.','6:9 simplifies to 2:3.'),
 ('ratios-2','ratios','Simplify 10:15.','Divide both terms by 5.','10:15 simplifies to 2:3.');
insert into private.answers values
 ('fractions-1',array['5/6']),('fractions-2',array['5/6']),
 ('decimals-1',array['0.06']),('decimals-2',array['0.6','0.60']),
 ('percentages-1',array['30']),('percentages-2',array['30']),
 ('linear-1',array['4','x=4']),('linear-2',array['7','x=7']),
 ('ratios-1',array['2:3','2/3']),('ratios-2',array['2:3','2/3']);
create table public.attempts (
  id uuid primary key, user_id uuid not null references auth.users on delete cascade,
  topic_id uuid not null, question_id text not null references public.practice_questions,
  answer text not null check(char_length(answer) between 1 and 300), correct boolean not null,
  created_at timestamptz not null default now(),
  foreign key(user_id,topic_id) references public.topics(user_id,id)
);
create table public.conversation_sessions (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade,
  mode text not null check(mode in ('tutor','academic','checkin')), topic_id uuid,
  title text not null default 'Study conversation', created_at timestamptz not null default now(),
  unique(user_id,id), foreign key(user_id,topic_id) references public.topics(user_id,id)
);
create table public.messages (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade,
  session_id uuid not null, role text not null check(role in ('user','assistant')),
  content text not null check(char_length(content) between 1 and 8000),
  created_at timestamptz not null default now(),
  foreign key(user_id,session_id) references public.conversation_sessions(user_id,id) on delete cascade
);
create table public.checkins (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade,
  topic_id uuid, local_date date not null, responses jsonb not null default '[]'::jsonb,
  summary text not null default '', status text not null default 'draft' check(status in ('draft','completed')),
  next_task text not null default '', completed_at timestamptz, created_at timestamptz not null default now(),
  unique(user_id,local_date), foreign key(user_id,topic_id) references public.topics(user_id,id),
  check(jsonb_typeof(responses)='array' and jsonb_array_length(responses)<=7)
);
create table public.notes (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade,
  topic_id uuid, content text not null check(char_length(content) between 1 and 4000),
  origin text not null default 'student' check(origin in ('student','legacy_demo')),
  source_key text, created_at timestamptz not null default now(), unique(user_id,source_key),
  foreign key(user_id,topic_id) references public.topics(user_id,id)
);
create table public.activity_events (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade,
  kind text not null check(kind in ('practice','checkin','task_completed','legacy_import')),
  source_key text not null, created_at timestamptz not null default now(), unique(user_id,source_key)
);
create table public.daily_plans (
  user_id uuid references auth.users on delete cascade, local_date date, created_at timestamptz default now(),
  primary key(user_id,local_date)
);
create table private.ai_requests (
  user_id uuid references auth.users on delete cascade, request_id uuid, session_id uuid not null,
  created_at timestamptz not null default now(), status text not null default 'pending', reply text,
  primary key(user_id,request_id)
);

do $$ declare t text; begin
  foreach t in array array['profiles','courses','topics','tasks','attempts','conversation_sessions','messages','checkins','notes','activity_events','daily_plans'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from anon, authenticated',t);
    execute format('grant select on public.%I to authenticated',t);
    execute format('create policy read_own on public.%I for select to authenticated using (%I = (select auth.uid()))',t,case when t='profiles' then 'id' else 'user_id' end);
  end loop;
  foreach t in array array['profiles','courses','topics','notes','conversation_sessions'] loop
    execute format('grant insert, update, delete on public.%I to authenticated',t);
    execute format('create policy write_own on public.%I for all to authenticated using (%I = (select auth.uid())) with check (%I = (select auth.uid()))',t,case when t='profiles' then 'id' else 'user_id' end,case when t='profiles' then 'id' else 'user_id' end);
  end loop;
end $$;
alter table public.practice_questions enable row level security;
grant select on public.practice_questions to authenticated;
create policy questions_read on public.practice_questions for select to authenticated using(true);
create index attempts_owner_topic on public.attempts(user_id,topic_id,created_at desc);
create index tasks_owner_due on public.tasks(user_id,due_date);
create index messages_owner_session on public.messages(user_id,session_id,created_at);
create index events_owner_time on public.activity_events(user_id,created_at);

create function private.validate_profile() returns trigger language plpgsql set search_path='' as $$
begin
  if not exists(select 1 from pg_timezone_names where name=new.timezone) then raise exception 'Use a valid timezone'; end if;
  if length(new.institution)>120 or length(new.department)>120 or length(new.programme)>120 or length(new.semester)>120 then raise exception 'Academic details are too long'; end if;
  if tg_op='UPDATE' then new.id=old.id;new.consent_at=old.consent_at;new.consent_version=old.consent_version; end if;
  return new;
end $$;
create trigger validate_profile before insert or update on public.profiles for each row execute function private.validate_profile();

create function public.onboard_student(p_name text,p_course text,p_topic text,p_practice text,p_timezone text,p_minutes integer,p_time time,p_research boolean)
returns void language plpgsql security definer set search_path='' as $$
declare c uuid; begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,0));
  if exists(select 1 from public.profiles where id=auth.uid()) then return; end if;
  insert into public.profiles(id,name,timezone,daily_minutes,checkin_time,research_consent) values(auth.uid(),trim(p_name),p_timezone,p_minutes,p_time,p_research);
  insert into public.courses(user_id,title) values(auth.uid(),trim(p_course)) returning id into c;
  insert into public.topics(user_id,course_id,title,practice_key) values(auth.uid(),c,trim(p_topic),p_practice);
end $$;

create function public.submit_practice(p_request uuid,p_topic uuid,p_question text,p_answer text)
returns public.attempts language plpgsql security definer set search_path='' as $$
declare a public.attempts; matches boolean; begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  perform 1 from public.topics t join public.practice_questions q on q.practice_key=t.practice_key
    where t.id=p_topic and t.user_id=auth.uid() and q.id=p_question;
  if not found then raise exception 'Practice topic or question unavailable'; end if;
  select regexp_replace(lower(trim(p_answer)),'\s','','g')=any(accepted) into matches from private.answers where question_id=p_question;
  insert into public.attempts(id,user_id,topic_id,question_id,answer,correct)
    values(p_request,auth.uid(),p_topic,p_question,trim(p_answer),matches) on conflict(id) do nothing;
  select * into a from public.attempts where id=p_request and user_id=auth.uid();
  if a.id is null or a.topic_id<>p_topic or a.question_id<>p_question or a.answer<>trim(p_answer) then raise exception 'Request conflict'; end if;
  insert into public.activity_events(user_id,kind,source_key) values(auth.uid(),'practice','attempt:'||p_request) on conflict do nothing;
  return a;
end $$;

create function public.generate_daily_plan() returns setof public.tasks
language plpgsql security definer set search_path='' as $$
declare p public.profiles; d date; t record; remaining integer; n integer; duration integer; begin
  select * into strict p from public.profiles where id=auth.uid();
  d=(now() at time zone p.timezone)::date;
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,0));
  if exists(select 1 from public.daily_plans where user_id=auth.uid() and local_date=d) then
    return query select * from public.tasks where user_id=auth.uid() and due_date<=d and status<>'completed' order by due_date,created_at; return;
  end if;
  select count(*),p.daily_minutes-coalesce(sum(minutes),0) into n,remaining from public.tasks where user_id=auth.uid() and due_date<=d and status<>'completed';
  for t in
    select topic.*, last_answer.correct from public.topics topic join public.courses c on c.id=topic.course_id
    left join lateral(select correct from public.attempts a where a.topic_id=topic.id and a.user_id=auth.uid() order by created_at desc limit 1) last_answer on true
    where topic.user_id=auth.uid() and not exists(select 1 from public.tasks task where task.user_id=auth.uid() and task.topic_id=topic.id and task.status<>'completed')
    order by (last_answer.correct=false) desc nulls last,c.priority desc,topic.created_at
  loop
    exit when n>=3 or remaining<5;
    duration=least(15,remaining);
    insert into public.tasks(user_id,topic_id,title,reason,expected_outcome,minutes,due_date,source_key)
    values(auth.uid(),t.id,'Review '||t.title,case when t.correct=false then 'Your latest practice answer needs another look.' else 'This topic is part of your selected course.' end,
      case when t.practice_key is not null then 'Explain the idea and complete a practice question.' else 'Write a short explanation and discuss a question in your check-in.' end,duration,d,'plan:'||d||':'||t.id) on conflict do nothing;
    remaining=remaining-duration; n=n+1;
  end loop;
  if n>0 then insert into public.daily_plans values(auth.uid(),d,now()) on conflict do nothing; end if;
  return query select * from public.tasks where user_id=auth.uid() and due_date<=d and status<>'completed' order by due_date,created_at;
end $$;

create function public.change_task(p_id uuid,p_status text,p_date date default null) returns public.tasks
language plpgsql security definer set search_path='' as $$
declare t public.tasks; begin
  if p_status not in ('planned','started','completed') then raise exception 'Invalid task status'; end if;
  update public.tasks set status=p_status,due_date=coalesce(p_date,due_date),completed_at=case when p_status='completed' then coalesce(completed_at,now()) else null end
    where id=p_id and user_id=auth.uid() returning * into t;
  if t.id is null then raise exception 'Task unavailable'; end if;
  if p_status='completed' then insert into public.activity_events(user_id,kind,source_key) values(auth.uid(),'task_completed','task:'||p_id) on conflict do nothing; end if;
  return t;
end $$;

create function public.save_checkin(p_id uuid,p_topic uuid,p_responses jsonb,p_summary text default '',p_next_task text default '',p_complete boolean default false)
returns public.checkins language plpgsql security definer set search_path='' as $$
declare c public.checkins; p public.profiles; d date; begin
  select * into strict p from public.profiles where id=auth.uid(); d=(now() at time zone p.timezone)::date;
  if p_topic is not null and not exists(select 1 from public.topics where id=p_topic and user_id=auth.uid()) then raise exception 'Topic unavailable'; end if;
  if jsonb_typeof(p_responses)<>'array' or jsonb_array_length(p_responses)>7 or length(p_responses::text)>12000 or length(p_summary)>12000 or length(p_next_task)>240 then raise exception 'Check-in is too large'; end if;
  if exists(select 1 from jsonb_array_elements(p_responses) v where jsonb_typeof(v)<>'string' or length(v#>>'{}')>1500) then raise exception 'Invalid response'; end if;
  if p_complete and (jsonb_array_length(p_responses)<>7 or exists(select 1 from jsonb_array_elements_text(p_responses) v where length(trim(v))=0) or length(trim(p_summary))=0 or length(trim(p_next_task))=0 or (p_responses->>5) !~ '^[1-5]$') then raise exception 'Complete all seven answers, confidence, summary and next task'; end if;
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,0));
  select * into c from public.checkins where id=p_id and user_id=auth.uid() for update;
  if c.id is not null and c.status='completed' then return c; end if;
  insert into public.checkins(id,user_id,topic_id,local_date,responses,summary,next_task,status,completed_at)
    values(p_id,auth.uid(),p_topic,coalesce(c.local_date,d),p_responses,p_summary,p_next_task,case when p_complete then 'completed' else 'draft' end,case when p_complete then now() end)
    on conflict(id) do update set topic_id=excluded.topic_id,responses=excluded.responses,summary=excluded.summary,next_task=excluded.next_task,status=excluded.status,completed_at=excluded.completed_at
    where public.checkins.user_id=auth.uid() returning * into c;
  if c.id is null then raise exception 'Check-in unavailable'; end if;
  if p_complete then
    insert into public.tasks(user_id,topic_id,title,reason,expected_outcome,minutes,due_date,source_key)
      values(auth.uid(),p_topic,trim(p_next_task),'You confirmed this next step during your check-in.','Review the topic and report what changed.',least(15,p.daily_minutes),d+1,'checkin:'||p_id) on conflict do nothing;
    insert into public.activity_events(user_id,kind,source_key) values(auth.uid(),'checkin','checkin:'||p_id) on conflict do nothing;
  end if; return c;
end $$;

create function public.import_legacy(p_notes jsonb) returns integer language plpgsql security definer set search_path='' as $$
declare item jsonb; n integer=0; begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  if jsonb_typeof(p_notes)<>'array' or jsonb_array_length(p_notes)>200 or length(p_notes::text)>500000 then raise exception 'Invalid import'; end if;
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,0));
  if exists(select 1 from public.activity_events where user_id=auth.uid() and source_key='legacy-import-v1') then return 0; end if;
  for item in select value from jsonb_array_elements(p_notes) loop
    if jsonb_typeof(item)<>'string' or length(trim(item#>>'{}')) not between 1 and 4000 then raise exception 'Invalid imported note'; end if;
    insert into public.notes(user_id,content,origin) values(auth.uid(),item#>>'{}','legacy_demo'); n=n+1;
  end loop;
  insert into public.activity_events(user_id,kind,source_key) values(auth.uid(),'legacy_import','legacy-import-v1'); return n;
end $$;

-- Reserve an AI request and enforce a persistent per-student limit.
create function public.begin_ai_request(p_request uuid,p_session uuid,p_content text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare r private.ai_requests; begin
  if auth.uid() is null or length(trim(p_content)) not between 1 and 1500 then raise exception 'Invalid request'; end if;
  if not exists(select 1 from public.conversation_sessions where id=p_session and user_id=auth.uid() and mode in ('tutor','academic')) then raise exception 'Session unavailable'; end if;
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,0));
  select * into r from private.ai_requests where user_id=auth.uid() and request_id=p_request;
  if r.request_id is not null then return jsonb_build_object('status',r.status,'reply',r.reply); end if;
  if (select count(*) from private.ai_requests where user_id=auth.uid() and created_at>now()-interval '10 minutes')>=18 then raise exception 'Please wait before sending more questions'; end if;
  insert into private.ai_requests(user_id,request_id,session_id) values(auth.uid(),p_request,p_session);
  insert into public.messages(id,user_id,session_id,role,content) values(p_request,auth.uid(),p_session,'user',trim(p_content));
  return jsonb_build_object('status','new');
end $$;
create function public.finish_ai_request(p_user uuid,p_request uuid,p_reply text,p_success boolean) returns void
language plpgsql security definer set search_path='' as $$
declare r private.ai_requests; begin
  select * into strict r from private.ai_requests where user_id=p_user and request_id=p_request for update;
  if r.status<>'pending' then return; end if;
  if p_success then
    insert into public.messages(user_id,session_id,role,content) values(p_user,r.session_id,'assistant',p_reply);
  end if;
  update private.ai_requests set status=case when p_success then 'completed' else 'failed' end,reply=p_reply where user_id=p_user and request_id=p_request;
end $$;

revoke all on function public.onboard_student(text,text,text,text,text,integer,time,boolean),public.submit_practice(uuid,uuid,text,text),public.generate_daily_plan(),public.change_task(uuid,text,date),public.save_checkin(uuid,uuid,jsonb,text,text,boolean),public.import_legacy(jsonb),public.begin_ai_request(uuid,uuid,text),public.finish_ai_request(uuid,uuid,text,boolean) from public,anon;
grant execute on function public.onboard_student(text,text,text,text,text,integer,time,boolean) to authenticated;
grant execute on function public.submit_practice(uuid,uuid,text,text),public.generate_daily_plan(),public.change_task(uuid,text,date),public.save_checkin(uuid,uuid,jsonb,text,text,boolean),public.import_legacy(jsonb),public.begin_ai_request(uuid,uuid,text) to authenticated;
revoke all on function public.finish_ai_request(uuid,uuid,text,boolean) from authenticated;
grant execute on function public.finish_ai_request(uuid,uuid,text,boolean) to service_role;
