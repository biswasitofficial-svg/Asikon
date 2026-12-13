-- Asikon free AI chat and 15-minute voice-study pilot.
-- Additive only: existing student records and other applications are untouched.

create table if not exists public.asikon_ai_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  chat_count integer not null default 0 check (chat_count >= 0),
  voice_seconds integer not null default 0 check (voice_seconds >= 0),
  primary key (user_id, day)
);
alter table public.asikon_ai_usage enable row level security;
drop policy if exists "Users read own AI usage" on public.asikon_ai_usage;
create policy "Users read own AI usage"
  on public.asikon_ai_usage for select to authenticated
  using ((select auth.uid()) = user_id);
revoke insert, update, delete on public.asikon_ai_usage from anon, authenticated;
grant select on public.asikon_ai_usage to authenticated;
grant all on public.asikon_ai_usage to service_role;

-- Provider consent is explicit, versioned and shared across the student's devices.
create table if not exists public.asikon_ai_consents (
  user_id uuid primary key references auth.users(id) on delete cascade,
  consent_version text not null,
  providers text[] not null default array['gemini','groq']::text[],
  consented_at timestamptz not null default now(),
  check (providers <@ array['gemini','groq']::text[])
);
alter table public.asikon_ai_consents enable row level security;
drop policy if exists "Users read own AI provider consent" on public.asikon_ai_consents;
create policy "Users read own AI provider consent"
  on public.asikon_ai_consents for select to authenticated
  using ((select auth.uid()) = user_id);
revoke insert, update, delete on public.asikon_ai_consents from anon, authenticated;
grant select on public.asikon_ai_consents to authenticated;
grant all on public.asikon_ai_consents to service_role;

create or replace function public.asikon_save_ai_consent(
  p_user uuid,
  p_version text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_user is null or p_version <> '2026-12-13-v1' then
    raise exception 'Invalid AI provider consent';
  end if;
  insert into public.asikon_ai_consents(user_id, consent_version, providers, consented_at)
  values (p_user, p_version, array['gemini','groq']::text[], now())
  on conflict (user_id) do update
    set consent_version = excluded.consent_version,
        providers = excluded.providers,
        consented_at = excluded.consented_at;
  return jsonb_build_object('consented', true, 'version', p_version);
end;
$$;
revoke all on function public.asikon_save_ai_consent(uuid,text) from public, anon, authenticated;
grant execute on function public.asikon_save_ai_consent(uuid,text) to service_role;

create or replace function public.asikon_reserve_ai_usage(
  p_user uuid,
  p_kind text,
  p_chat_limit integer default 20,
  p_voice_limit_seconds integer default 900,
  p_voice_seconds integer default 0
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_timezone text;
  v_day date;
  v_row public.asikon_ai_usage%rowtype;
begin
  if p_user is null then raise exception 'User required'; end if;
  if p_kind not in ('chat','voice') then raise exception 'Invalid usage kind'; end if;

  select timezone into v_timezone
  from public.asikon_profiles
  where id = p_user;

  if v_timezone is null or not exists (
    select 1 from pg_catalog.pg_timezone_names where name = v_timezone
  ) then
    v_timezone := 'Asia/Dhaka';
  end if;
  v_day := (now() at time zone v_timezone)::date;

  insert into public.asikon_ai_usage(user_id, day)
  values (p_user, v_day)
  on conflict (user_id, day) do nothing;

  select * into v_row
  from public.asikon_ai_usage
  where user_id = p_user and day = v_day
  for update;

  if p_kind = 'chat' then
    if v_row.chat_count >= greatest(0, p_chat_limit) then
      return jsonb_build_object(
        'allowed', false,
        'chat_count', v_row.chat_count,
        'voice_seconds', v_row.voice_seconds
      );
    end if;
    update public.asikon_ai_usage
    set chat_count = chat_count + 1
    where user_id = p_user and day = v_day
    returning * into v_row;
  else
    if v_row.voice_seconds + greatest(0, p_voice_seconds) > greatest(0, p_voice_limit_seconds) then
      return jsonb_build_object(
        'allowed', false,
        'chat_count', v_row.chat_count,
        'voice_seconds', v_row.voice_seconds
      );
    end if;
    update public.asikon_ai_usage
    set voice_seconds = voice_seconds + greatest(0, p_voice_seconds)
    where user_id = p_user and day = v_day
    returning * into v_row;
  end if;

  return jsonb_build_object(
    'allowed', true,
    'chat_count', v_row.chat_count,
    'voice_seconds', v_row.voice_seconds
  );
end;
$$;
revoke all on function public.asikon_reserve_ai_usage(uuid,text,integer,integer,integer) from public, anon, authenticated;
grant execute on function public.asikon_reserve_ai_usage(uuid,text,integer,integer,integer) to service_role;

create or replace function public.asikon_release_ai_usage(
  p_user uuid,
  p_kind text,
  p_chat_count integer default 1
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_timezone text;
  v_day date;
begin
  if p_user is null or p_kind <> 'chat' then return; end if;
  select timezone into v_timezone from public.asikon_profiles where id = p_user;
  if v_timezone is null or not exists (
    select 1 from pg_catalog.pg_timezone_names where name = v_timezone
  ) then
    v_timezone := 'Asia/Dhaka';
  end if;
  v_day := (now() at time zone v_timezone)::date;
  update public.asikon_ai_usage
  set chat_count = greatest(0, chat_count - greatest(0, p_chat_count))
  where user_id = p_user and day = v_day;
end;
$$;
revoke all on function public.asikon_release_ai_usage(uuid,text,integer) from public, anon, authenticated;
grant execute on function public.asikon_release_ai_usage(uuid,text,integer) to service_role;

alter table public.asikon_voice_sessions
  add column if not exists request_id uuid,
  add column if not exists topic_id uuid references public.asikon_topics(id) on delete set null,
  add column if not exists duration_seconds integer not null default 0;

alter table public.asikon_voice_sessions
  drop constraint if exists asikon_voice_sessions_status_check;
alter table public.asikon_voice_sessions
  add constraint asikon_voice_sessions_status_check
  check (status in ('connecting','active','completed','partial','missed','declined','failed','ended'));
alter table public.asikon_voice_sessions
  drop constraint if exists asikon_voice_sessions_duration_seconds_check;
alter table public.asikon_voice_sessions
  add constraint asikon_voice_sessions_duration_seconds_check
  check (duration_seconds between 0 and 900);

create table if not exists public.asikon_call_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  local_date date not null,
  status text not null check (status in ('missed','declined')),
  attempt integer not null check (attempt between 0 and 2),
  scheduled_at timestamptz not null,
  created_at timestamptz not null default now(),
  unique (user_id, local_date, status, attempt)
);
alter table public.asikon_call_events enable row level security;
drop policy if exists "Users read own call events" on public.asikon_call_events;
create policy "Users read own call events"
  on public.asikon_call_events for select to authenticated
  using ((select auth.uid()) = user_id);
revoke insert, update, delete on public.asikon_call_events from anon, authenticated;
grant select on public.asikon_call_events to authenticated;
grant all on public.asikon_call_events to service_role;

create or replace function public.asikon_record_call_event(
  p_user uuid,
  p_status text,
  p_attempt integer,
  p_scheduled_at timestamptz
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_timezone text;
  v_day date;
begin
  if p_user is null or p_status not in ('missed','declined') or p_attempt not between 0 and 2 then
    raise exception 'Invalid call event';
  end if;
  select timezone into v_timezone from public.asikon_profiles where id = p_user;
  if v_timezone is null or not exists (
    select 1 from pg_catalog.pg_timezone_names where name = v_timezone
  ) then v_timezone := 'Asia/Dhaka'; end if;
  v_day := (coalesce(p_scheduled_at, now()) at time zone v_timezone)::date;
  insert into public.asikon_call_events(user_id, local_date, status, attempt, scheduled_at)
  values (p_user, v_day, p_status, p_attempt, coalesce(p_scheduled_at, now()))
  on conflict (user_id, local_date, status, attempt) do nothing;
  return jsonb_build_object('saved', true, 'local_date', v_day);
end;
$$;
revoke all on function public.asikon_record_call_event(uuid,text,integer,timestamptz) from public, anon, authenticated;
grant execute on function public.asikon_record_call_event(uuid,text,integer,timestamptz) to service_role;
revoke all on function public.asikon_record_voice_evidence(uuid,uuid,uuid,uuid,text,text,text) from public, anon, authenticated;
grant execute on function public.asikon_record_voice_evidence(uuid,uuid,uuid,uuid,text,text,text) to service_role;




create unique index if not exists asikon_voice_sessions_request_unique
  on public.asikon_voice_sessions(user_id, request_id)
  where request_id is not null;

-- Idempotent reservation: a retry with the same request ID returns the same call.
-- A different device cannot open a second daily call for the same student.
create or replace function public.asikon_reserve_voice(
  p_user uuid,
  p_request uuid,
  p_topic uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session public.asikon_voice_sessions%rowtype;
  v_timezone text;
  v_day date;
begin
  if p_user is null or p_request is null then
    raise exception 'A user and request are required';
  end if;

  select * into v_session
  from public.asikon_voice_sessions
  where user_id = p_user and request_id = p_request;
  if v_session.id is not null then
    return jsonb_build_object('created', false, 'session', to_jsonb(v_session));
  end if;

  perform pg_advisory_xact_lock(hashtextextended('asikon-voice:' || p_user::text, 0));

  select * into v_session
  from public.asikon_voice_sessions
  where user_id = p_user and request_id = p_request;
  if v_session.id is not null then
    return jsonb_build_object('created', false, 'session', to_jsonb(v_session));
  end if;

  select timezone into v_timezone from public.asikon_profiles where id = p_user;
  if v_timezone is null or not exists (
    select 1 from pg_catalog.pg_timezone_names where name = v_timezone
  ) then
    v_timezone := 'Asia/Dhaka';
  end if;
  v_day := (now() at time zone v_timezone)::date;

  if p_topic is not null and not exists (
    select 1 from public.asikon_topics where id = p_topic and user_id = p_user
  ) then
    raise exception 'Study topic unavailable';
  end if;

  update public.asikon_voice_sessions
  set status = 'ended', ended_at = now()
  where user_id = p_user
    and status in ('connecting','active')
    and ends_at <= now();

  if exists (
    select 1 from public.asikon_voice_sessions
    where user_id = p_user and status in ('connecting','active')
  ) then
    raise exception 'A voice session is already active';
  end if;

  if (
    select count(*) from public.asikon_voice_sessions
    where user_id = p_user
      and (created_at at time zone v_timezone)::date = v_day
  ) >= 1 then
    raise exception 'Daily voice session limit reached';
  end if;

  insert into public.asikon_voice_sessions(user_id, request_id, topic_id)
  values (p_user, p_request, p_topic)
  returning * into v_session;

  return jsonb_build_object('created', true, 'session', to_jsonb(v_session));
end;
$$;
revoke all on function public.asikon_reserve_voice(uuid,uuid,uuid) from public, anon, authenticated;
grant execute on function public.asikon_reserve_voice(uuid,uuid,uuid) to service_role;

create table if not exists public.asikon_voice_evidence (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null unique,
  user_id uuid not null references auth.users(id) on delete cascade,
  voice_session_id uuid not null references public.asikon_voice_sessions(id) on delete cascade,
  topic_id uuid references public.asikon_topics(id) on delete set null,
  concept text not null default '' check (char_length(concept) <= 120),
  assessment text not null check (assessment in ('correct','incorrect','unclear')),
  feedback text not null default '' check (char_length(feedback) <= 500),
  attempt integer not null check (attempt > 0),
  local_date date not null,
  created_at timestamptz not null default now()
);
alter table public.asikon_voice_evidence enable row level security;
drop policy if exists "Students read own voice evidence" on public.asikon_voice_evidence;
create policy "Students read own voice evidence"
  on public.asikon_voice_evidence for select to authenticated
  using ((select auth.uid()) = user_id);
revoke insert, update, delete on public.asikon_voice_evidence from anon, authenticated;
grant select on public.asikon_voice_evidence to authenticated;
grant all on public.asikon_voice_evidence to service_role;
create index if not exists asikon_voice_evidence_owner_topic_time
  on public.asikon_voice_evidence(user_id, topic_id, local_date desc, created_at desc);
create index if not exists asikon_voice_evidence_session_time
  on public.asikon_voice_evidence(voice_session_id, created_at);

create or replace function public.asikon_record_voice_evidence(
  p_user uuid,
  p_request uuid,
  p_session uuid,
  p_topic uuid,
  p_concept text,
  p_assessment text,
  p_feedback text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_timezone text;
  v_day date;
  v_concept text;
  v_attempt integer;
begin
  if p_user is null or p_request is null or p_session is null
     or p_assessment not in ('correct','incorrect','unclear') then
    raise exception 'Invalid checked-answer evidence';
  end if;
  select timezone into v_timezone from public.asikon_profiles where id = p_user;
  if v_timezone is null or not exists (
    select 1 from pg_catalog.pg_timezone_names where name = v_timezone
  ) then v_timezone := 'Asia/Dhaka'; end if;
  v_day := (now() at time zone v_timezone)::date;
  v_concept := left(trim(coalesce(p_concept,'')),120);
  if v_concept = '' then v_concept := 'general'; end if;

  if not exists (
    select 1 from public.asikon_voice_sessions
    where id = p_session and user_id = p_user
  ) then raise exception 'Study call unavailable'; end if;
  if p_topic is not null and not exists (
    select 1 from public.asikon_topics where id = p_topic and user_id = p_user
  ) then raise exception 'Study topic unavailable'; end if;

  select count(*)::integer + 1 into v_attempt
  from public.asikon_voice_evidence
  where user_id = p_user and topic_id is not distinct from p_topic
    and concept = v_concept and local_date = v_day;

  insert into public.asikon_voice_evidence(
    request_id,user_id,voice_session_id,topic_id,concept,assessment,feedback,attempt,local_date
  )
  values (
    p_request,p_user,p_session,p_topic,v_concept,p_assessment,
    left(coalesce(p_feedback,''),500),v_attempt,v_day
  )
  on conflict (request_id) do nothing;

  return jsonb_build_object('saved',true,'attempt',v_attempt,'local_date',v_day);
end;
$$;
revoke all on function public.asikon_record_voice_evidence(uuid,uuid,uuid,uuid,text,text,text) from public, anon, authenticated;
grant execute on function public.asikon_record_voice_evidence(uuid,uuid,uuid,uuid,text,text,text) to service_role;

drop function if exists public.asikon_complete_voice_session(uuid,uuid,text,text,uuid);

create function public.asikon_complete_voice_session(
  p_user uuid,
  p_session uuid,
  p_summary text,
  p_next_task text,
  p_topic uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session public.asikon_voice_sessions%rowtype;
  v_timezone text;
  v_day date;
  v_daily_minutes integer;
  v_duration integer;
begin
  if p_user is null
     or char_length(trim(coalesce(p_summary,''))) not between 3 and 1200
     or char_length(trim(coalesce(p_next_task,''))) not between 3 and 240 then
    raise exception 'Review a short summary and one next-day task';
  end if;

  select * into v_session
  from public.asikon_voice_sessions
  where id = p_session and user_id = p_user
  for update;
  if v_session.id is null then raise exception 'Study call unavailable'; end if;
  if v_session.status = 'failed' then raise exception 'Study call failed'; end if;
  v_duration := greatest(0, least(900, floor(extract(epoch from (now() - v_session.created_at)))::integer));

  select timezone, daily_minutes
    into v_timezone, v_daily_minutes
  from public.asikon_profiles
  where id = p_user;
  if v_timezone is null or not exists (
    select 1 from pg_catalog.pg_timezone_names where name = v_timezone
  ) then
    v_timezone := 'Asia/Dhaka';
  end if;
  v_day := (now() at time zone v_timezone)::date;

  if p_topic is not null and not exists (
    select 1 from public.asikon_topics where id = p_topic and user_id = p_user
  ) then
    raise exception 'Topic unavailable';
  end if;

  update public.asikon_voice_sessions
  set summary = trim(p_summary),
      summary_approved_at = now(),
      status = case when v_duration >= 600 then 'completed' when v_duration > 0 then 'partial' else 'missed' end,
      duration_seconds = v_duration,
      ended_at = coalesce(ended_at, now())
  where id = p_session and user_id = p_user;

  insert into public.asikon_tasks(
    user_id, topic_id, title, reason, expected_outcome, minutes, due_date, source_key
  )
  values (
    p_user, p_topic, trim(p_next_task),
    'You confirmed this next step during your daily Asikon study call.',
    'Complete the task and explain what changed in your next study call.',
    least(15, greatest(1, coalesce(v_daily_minutes, 15))),
    v_day + 1,
    'voice-call:' || p_session::text
  )
  on conflict (user_id, source_key) do nothing;

  insert into public.asikon_activity_events(user_id, kind, source_key)
  values (p_user, 'checkin', 'voice-call:' || p_session::text)
  on conflict (user_id, source_key) do nothing;

  return jsonb_build_object('saved', true);
end;
$$;
revoke all on function public.asikon_complete_voice_session(uuid,uuid,text,text,uuid) from public, anon, authenticated;
grant execute on function public.asikon_complete_voice_session(uuid,uuid,text,text,uuid) to service_role;
revoke all on function public.asikon_record_call_event(uuid,text,integer,timestamptz) from public, anon, authenticated;
grant execute on function public.asikon_record_call_event(uuid,text,integer,timestamptz) to service_role;


-- A blocked 21st chat message must not appear in the student's conversation.
create or replace function public.asikon_cancel_ai_request(p_user uuid, p_request uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_request asikon_private.ai_requests%rowtype;
begin
  select * into v_request
  from asikon_private.ai_requests
  where user_id = p_user and request_id = p_request
  for update;
  if v_request.request_id is null or v_request.status <> 'pending' then return; end if;

  delete from public.asikon_messages
  where id = p_request and user_id = p_user and role = 'user';

  update asikon_private.ai_requests
  set status = 'failed', reply = 'Daily free AI chat allowance reached.'
  where user_id = p_user and request_id = p_request;
end;
$$;
revoke all on function public.asikon_cancel_ai_request(uuid,uuid) from public, anon, authenticated;
grant execute on function public.asikon_cancel_ai_request(uuid,uuid) to service_role;


-- The Worker service role invokes the quota/summary routines and writes approved results.
grant select on public.asikon_profiles, public.asikon_conversation_sessions, public.asikon_topics to service_role;
grant select, insert, update on public.asikon_voice_sessions to service_role;
grant select, insert on public.asikon_tasks, public.asikon_activity_events to service_role;


-- Include new AI, call-attendance and evidence records in the existing
-- student-requested learning-data deletion workflow.
create or replace function public.asikon_delete_learning_data()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  perform pg_advisory_xact_lock(hashtextextended('asikon:' || auth.uid()::text, 0));
  delete from asikon_private.ai_requests where user_id = auth.uid();
  delete from public.asikon_voice_evidence where user_id = auth.uid();
  delete from public.asikon_voice_sessions where user_id = auth.uid();
  delete from public.asikon_ai_usage where user_id = auth.uid();
  delete from public.asikon_ai_consents where user_id = auth.uid();
  delete from public.asikon_call_events where user_id = auth.uid();
  delete from public.asikon_messages where user_id = auth.uid();
  delete from public.asikon_conversation_sessions where user_id = auth.uid();
  delete from public.asikon_checkins where user_id = auth.uid();
  delete from public.asikon_attempts where user_id = auth.uid();
  delete from public.asikon_notes where user_id = auth.uid();
  delete from public.asikon_tasks where user_id = auth.uid();
  delete from public.asikon_topics where user_id = auth.uid();
  delete from public.asikon_courses where user_id = auth.uid();
  delete from public.asikon_activity_events where user_id = auth.uid();
  delete from public.asikon_daily_plans where user_id = auth.uid();
  delete from public.asikon_profiles where id = auth.uid();
end;
$$;
revoke all on function public.asikon_delete_learning_data() from public, anon;
grant execute on function public.asikon_delete_learning_data() to authenticated;
