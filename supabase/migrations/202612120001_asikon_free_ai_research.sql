-- Additive, consent-gated Asikon AI, concept and research features.
-- No external app tables or Auth configuration are changed.

alter table public.asikon_profiles
  add column if not exists preferred_language text not null default 'en',
  add column if not exists study_consent_at timestamptz,
  add column if not exists study_consent_version text,
  add column if not exists study_withdrawn_at timestamptz,
  add column if not exists study_id uuid,
  add column if not exists last_support_offer_at timestamptz,
  add column if not exists activity_tracking_started_at timestamptz not null default now();
do $$ begin
  if not exists (select 1 from pg_constraint where conname='asikon_profiles_preferred_language_check') then
    alter table public.asikon_profiles add constraint asikon_profiles_preferred_language_check
      check (preferred_language in ('bn','en'));
  end if;
end $$;

alter table public.asikon_practice_questions add column if not exists concept_key text;
update public.asikon_practice_questions set concept_key=practice_key where concept_key is null;
alter table public.asikon_practice_questions alter column concept_key set not null;
alter table public.asikon_checkins add column if not exists concept_key text;

alter table public.asikon_voice_sessions
  add column if not exists mode text not null default 'openai-realtime',
  add column if not exists last_heartbeat_at timestamptz,
  add column if not exists seconds_accounted integer not null default 0;
do $$ begin
  if not exists (select 1 from pg_constraint where conname='asikon_voice_sessions_mode_check') then
    alter table public.asikon_voice_sessions add constraint asikon_voice_sessions_mode_check
      check (mode in ('openai-realtime','browser'));
  end if;
end $$;

create table public.asikon_ai_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  chat_count integer not null default 0 check (chat_count >= 0),
  voice_seconds integer not null default 0 check (voice_seconds between 0 and 86400),
  updated_at timestamptz not null default now(),
  primary key (user_id, day)
);
alter table public.asikon_ai_usage enable row level security;
revoke all on public.asikon_ai_usage from public, anon, authenticated;
grant select on public.asikon_ai_usage to authenticated;
grant all on public.asikon_ai_usage to service_role;
create policy ai_usage_read_own on public.asikon_ai_usage
  for select to authenticated using (user_id=(select auth.uid()));

create table public.asikon_ai_replies (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  content text not null check (char_length(content) between 1 and 8000),
  provider text not null check (char_length(provider) between 1 and 40),
  model text not null check (char_length(model) between 1 and 120),
  prompt_version text not null check (char_length(prompt_version) between 1 and 60),
  created_at timestamptz not null default now(),
  unique(user_id,id)
);
alter table public.asikon_ai_replies enable row level security;
revoke all on public.asikon_ai_replies from public, anon, authenticated;
grant select on public.asikon_ai_replies to authenticated;
grant all on public.asikon_ai_replies to service_role;
create policy ai_replies_read_own on public.asikon_ai_replies
  for select to authenticated using (user_id=(select auth.uid()));
alter table public.asikon_messages
  add column if not exists ai_reply_id uuid references public.asikon_ai_replies(id) on delete set null;
alter table public.asikon_shared_reports
  add column if not exists ai_reply_id uuid references public.asikon_ai_replies(id) on delete set null;
alter table public.asikon_teacher_reviews
  add column if not exists ai_reply_id uuid references public.asikon_ai_replies(id) on delete set null,
  add column if not exists provider text,
  add column if not exists model text,
  add column if not exists prompt_version text,
  add column if not exists study_id uuid,
  add column if not exists reviewer_study_id uuid,
  add column if not exists pair_study_id uuid,
  add column if not exists blind_pair_id uuid,
  add column if not exists blind_candidate text;
alter table public.asikon_teacher_reviews
  drop constraint if exists asikon_teacher_reviews_report_id_teacher_id_key;
create unique index if not exists asikon_teacher_reviews_single_review
  on public.asikon_teacher_reviews(report_id,teacher_id) where blind_pair_id is null;
create unique index if not exists asikon_teacher_reviews_blind_candidate
  on public.asikon_teacher_reviews(blind_pair_id,teacher_id,blind_candidate) where blind_pair_id is not null;
do $$ begin
  if not exists (select 1 from pg_constraint where conname='asikon_teacher_reviews_blind_candidate_check') then
    alter table public.asikon_teacher_reviews add constraint asikon_teacher_reviews_blind_candidate_check
      check (blind_candidate is null or blind_candidate in ('A','B'));
  end if;
end $$;

create table public.asikon_concept_progress (
  user_id uuid not null references auth.users(id) on delete cascade,
  concept_key text not null check (char_length(concept_key) between 1 and 100),
  bkt_mastery double precision not null default 0.30 check (bkt_mastery between 0 and 1),
  running_rate double precision not null default 0.50 check (running_rate between 0 and 1),
  attempt_count integer not null default 0 check (attempt_count >= 0),
  correct_count integer not null default 0 check (correct_count between 0 and attempt_count),
  updated_at timestamptz not null default now(),
  primary key(user_id,concept_key)
);
alter table public.asikon_concept_progress enable row level security;
revoke all on public.asikon_concept_progress from public,anon,authenticated;
grant select on public.asikon_concept_progress to authenticated;
grant all on public.asikon_concept_progress to service_role;
create policy concept_progress_read_own on public.asikon_concept_progress
  for select to authenticated using (user_id=(select auth.uid()));

create table public.asikon_concept_predictions (
  id uuid primary key default gen_random_uuid(),
  study_id uuid not null,
  attempt_id uuid not null references public.asikon_attempts(id) on delete cascade,
  concept_key text not null,
  bkt_probability double precision not null check (bkt_probability between 0 and 1),
  running_probability double precision not null check (running_probability between 0 and 1),
  target_correct boolean not null,
  predicted_at timestamptz not null,
  dialogue_study_id uuid,
  unique(attempt_id)
);
alter table public.asikon_concept_predictions enable row level security;
revoke all on public.asikon_concept_predictions from public,anon,authenticated;
grant all on public.asikon_concept_predictions to service_role;

create table public.asikon_research_events (
  id uuid primary key default gen_random_uuid(),
  study_id uuid not null,
  event_type text not null check (event_type in ('ai_reply','early_support_signal','blind_review_pair','support_offer_shown','support_offer_accepted','app_activity')),
  provider text,
  model text,
  prompt_version text,
  reply_id uuid references public.asikon_ai_replies(id) on delete set null,
  concept_key text,
  bkt_prediction double precision,
  running_prediction double precision,
  signal_score jsonb,
  feature_version text,
  created_at timestamptz not null default now()
);
alter table public.asikon_research_events enable row level security;
revoke all on public.asikon_research_events from public,anon,authenticated;
grant all on public.asikon_research_events to service_role;
create index asikon_research_events_study_time on public.asikon_research_events(study_id,created_at);

create table public.asikon_learning_activity (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  event_type text not null check (event_type in ('click','open','resource_open','submission')),
  resource_key text not null check (char_length(resource_key) between 1 and 80),
  created_at timestamptz not null default now()
);
alter table public.asikon_learning_activity enable row level security;
revoke all on public.asikon_learning_activity from public,anon,authenticated;
grant select on public.asikon_learning_activity to authenticated;
grant all on public.asikon_learning_activity to service_role;
create policy learning_activity_read_own on public.asikon_learning_activity
  for select to authenticated using (user_id=(select auth.uid()));
create index asikon_learning_activity_owner_time on public.asikon_learning_activity(user_id,created_at);
create index asikon_learning_activity_resource on public.asikon_learning_activity(user_id,resource_key);

create table public.asikon_blind_review_pairs (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.asikon_shared_reports(id) on delete cascade,
  student_user_id uuid not null references auth.users(id) on delete cascade,
  teacher_id uuid not null references public.asikon_teachers(user_id) on delete cascade,
  study_id uuid not null,
  pair_study_id uuid not null default gen_random_uuid() unique,
  candidate_a_content text not null check (char_length(candidate_a_content) between 1 and 8000),
  candidate_b_content text not null check (char_length(candidate_b_content) between 1 and 8000),
  prompt_version text not null,
  created_at timestamptz not null default now(),
  unique(report_id,teacher_id)
);
alter table public.asikon_blind_review_pairs enable row level security;
revoke all on public.asikon_blind_review_pairs from public,anon,authenticated;
grant select on public.asikon_blind_review_pairs to authenticated;
grant all on public.asikon_blind_review_pairs to service_role;
create policy blind_pairs_teacher_read on public.asikon_blind_review_pairs
  for select to authenticated using (teacher_id=(select auth.uid()));

create table asikon_private.asikon_blind_review_provenance (
  pair_id uuid not null references public.asikon_blind_review_pairs(id) on delete cascade,
  candidate text not null check (candidate in ('A','B')),
  ai_reply_id uuid not null references public.asikon_ai_replies(id) on delete cascade,
  provider text not null,
  model text not null,
  prompt_version text not null,
  primary key(pair_id,candidate)
);
alter table asikon_private.asikon_blind_review_provenance enable row level security;
revoke all on asikon_private.asikon_blind_review_provenance from public,anon,authenticated;
grant all on asikon_private.asikon_blind_review_provenance to service_role;

create table asikon_private.asikon_research_reviewers (
  study_id uuid not null,
  teacher_id uuid not null references auth.users(id) on delete cascade,
  reviewer_study_id uuid not null default gen_random_uuid(),
  primary key(study_id,teacher_id),
  unique(study_id,reviewer_study_id)
);

create table asikon_private.asikon_research_dialogues (
  study_id uuid not null,
  local_day date not null,
  dialogue_study_id uuid not null default gen_random_uuid(),
  primary key(study_id,local_day),
  unique(study_id,dialogue_study_id)
);
alter table asikon_private.asikon_research_dialogues enable row level security;
revoke all on asikon_private.asikon_research_dialogues from public,anon,authenticated;
grant all on asikon_private.asikon_research_dialogues to service_role;
alter table asikon_private.asikon_research_reviewers enable row level security;
revoke all on asikon_private.asikon_research_reviewers from public,anon,authenticated;
grant all on asikon_private.asikon_research_reviewers to service_role;

alter table public.asikon_teacher_reviews
  add constraint asikon_teacher_reviews_blind_pair_fk
  foreign key (blind_pair_id) references public.asikon_blind_review_pairs(id) on delete cascade;

create index if not exists asikon_ai_replies_owner_time on public.asikon_ai_replies(user_id,created_at desc);
create index if not exists asikon_concept_progress_low on public.asikon_concept_progress(user_id,bkt_mastery,running_rate);
create index if not exists asikon_concept_predictions_study on public.asikon_concept_predictions(study_id,predicted_at);
create index if not exists asikon_blind_pairs_teacher on public.asikon_blind_review_pairs(teacher_id,created_at desc);

create function public.asikon_set_checkin_concept() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  new.concept_key:=null;
  if new.topic_id is not null then
    select t.practice_key into new.concept_key from public.asikon_topics t
      where t.id=new.topic_id and t.user_id=new.user_id;
  end if;
  return new;
end $$;
drop trigger if exists asikon_checkin_concept on public.asikon_checkins;
create trigger asikon_checkin_concept before insert or update of topic_id on public.asikon_checkins
  for each row execute function public.asikon_set_checkin_concept();

create function public.asikon_capture_concept_prediction() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  v_concept text;
  v_mastery double precision;
  v_attempts integer;
  v_correct integer;
  v_bkt double precision;
  v_running double precision;
  v_posterior double precision;
  v_study uuid;
  v_timezone text;
  v_day date;
  v_dialogue uuid;
  v_now timestamptz:=new.created_at;
begin
  select q.concept_key into v_concept from public.asikon_practice_questions q where q.id=new.question_id;
  if v_concept is null then return new; end if;
  perform pg_advisory_xact_lock(hashtextextended('asikon-concept:'||new.user_id::text||':'||v_concept,0));
  select cp.bkt_mastery,cp.attempt_count,cp.correct_count
    into v_mastery,v_attempts,v_correct
    from public.asikon_concept_progress cp
    where cp.user_id=new.user_id and cp.concept_key=v_concept for update;
  v_mastery:=coalesce(v_mastery,0.30);
  v_attempts:=coalesce(v_attempts,0);
  v_correct:=coalesce(v_correct,0);
  -- Fixed BKT (prior .30, learn .10, guess .20, slip .10), never fitted.
  v_bkt:=v_mastery*(1-0.10)+(1-v_mastery)*0.20;
  -- Laplace-smoothed running correct rate before this answer.
  v_running:=(v_correct+1.0)/(v_attempts+2.0);
  select p.study_id,p.timezone into v_study,v_timezone from public.asikon_profiles p
    where p.id=new.user_id and p.study_consent_at is not null and p.study_withdrawn_at is null;
  if v_study is not null then
    v_day:=(v_now at time zone coalesce(v_timezone,'UTC'))::date;
    insert into asikon_private.asikon_research_dialogues(study_id,local_day)
      values(v_study,v_day) on conflict do nothing;
    select dialogue_study_id into v_dialogue from asikon_private.asikon_research_dialogues
      where study_id=v_study and local_day=v_day;
    insert into public.asikon_concept_predictions(study_id,attempt_id,concept_key,bkt_probability,running_probability,target_correct,predicted_at,dialogue_study_id)
      values(v_study,new.id,v_concept,v_bkt,v_running,new.correct,v_now,v_dialogue)
      on conflict(attempt_id) do nothing;
  end if;
  if new.correct then
    v_posterior:=v_mastery*0.90/greatest(v_bkt,1e-12);
  else
    v_posterior:=v_mastery*0.10/greatest(1-v_bkt,1e-12);
  end if;
  v_posterior:=least(1,greatest(0,v_posterior));
  v_mastery:=v_posterior+(1-v_posterior)*0.10;
  insert into public.asikon_concept_progress(user_id,concept_key,bkt_mastery,running_rate,attempt_count,correct_count,updated_at)
    values(new.user_id,v_concept,v_mastery,(v_correct+(case when new.correct then 1 else 0 end)+1.0)/(v_attempts+3.0),v_attempts+1,v_correct+(case when new.correct then 1 else 0 end),v_now)
  on conflict(user_id,concept_key) do update set
    bkt_mastery=excluded.bkt_mastery,running_rate=excluded.running_rate,
    attempt_count=excluded.attempt_count,correct_count=excluded.correct_count,updated_at=excluded.updated_at;
  return new;
end $$;
drop trigger if exists asikon_attempt_concept_prediction on public.asikon_attempts;
create trigger asikon_attempt_concept_prediction after insert on public.asikon_attempts
  for each row execute function public.asikon_capture_concept_prediction();

create function public.asikon_log_learning_activity(p_event_type text,p_resource_key text) returns void
language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); v_key text:=lower(trim(coalesce(p_resource_key,'')));
begin
  if uid is null then raise exception 'Sign in required'; end if;
  if p_event_type not in ('click','open','resource_open','submission') then raise exception 'Invalid activity event'; end if;
  if v_key !~ '^[a-z0-9][a-z0-9._:-]{0,79}$' then raise exception 'Invalid activity key'; end if;
  if (select count(*) from public.asikon_learning_activity where user_id=uid and created_at>=date_trunc('day',now()))>=500 then return; end if;
  insert into public.asikon_learning_activity(user_id,event_type,resource_key) values(uid,p_event_type,v_key);
  insert into public.asikon_research_events(study_id,event_type,signal_score)
    select p.study_id,'app_activity',jsonb_build_object('kind',p_event_type,'resource_key',v_key)
    from public.asikon_profiles p where p.id=uid and p.study_consent_at is not null and p.study_withdrawn_at is null;
end $$;
revoke all on function public.asikon_log_learning_activity(text,text) from public,anon;
grant execute on function public.asikon_log_learning_activity(text,text) to authenticated;

create function public.asikon_consume_ai_quota(p_user uuid,p_kind text,p_limit integer) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_day date; v_count integer;
begin
  if p_kind<>'chat' or p_limit<1 or p_limit>500 then raise exception 'Invalid AI quota request'; end if;
  select (now() at time zone coalesce(p.timezone,'UTC'))::date into v_day
    from public.asikon_profiles p where p.id=p_user;
  if v_day is null then raise exception 'Student profile unavailable'; end if;
  perform pg_advisory_xact_lock(hashtextextended('asikon-ai-usage:'||p_user::text||':'||v_day::text,0));
  insert into public.asikon_ai_usage(user_id,day) values(p_user,v_day) on conflict do nothing;
  select chat_count into v_count from public.asikon_ai_usage where user_id=p_user and day=v_day for update;
  if v_count>=p_limit then raise exception using errcode='P0001',message='AI_CHAT_DAILY_LIMIT'; end if;
  update public.asikon_ai_usage set chat_count=chat_count+1,updated_at=now()
    where user_id=p_user and day=v_day returning chat_count into v_count;
  return jsonb_build_object('chat_count',v_count,'limit',p_limit);
end $$;
revoke all on function public.asikon_consume_ai_quota(uuid,text,integer) from public,anon,authenticated;
grant execute on function public.asikon_consume_ai_quota(uuid,text,integer) to service_role;

create function public.asikon_start_browser_voice(p_user uuid,p_limit integer) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_day date; v_used integer; v_session public.asikon_voice_sessions; v_timezone text;
begin
  select coalesce(timezone,'UTC') into v_timezone from public.asikon_profiles where id=p_user;
  if v_timezone is null or p_limit<1 or p_limit>3600 then raise exception 'Invalid voice quota'; end if;
  v_day:=(now() at time zone v_timezone)::date;
  perform pg_advisory_xact_lock(hashtextextended('asikon-ai-usage:'||p_user::text||':'||v_day::text,0));
  insert into public.asikon_ai_usage(user_id,day) values(p_user,v_day) on conflict do nothing;
  select voice_seconds into v_used from public.asikon_ai_usage where user_id=p_user and day=v_day for update;
  if v_used>=p_limit then raise exception using errcode='P0001',message='AI_VOICE_DAILY_LIMIT'; end if;
  update public.asikon_voice_sessions set status='ended',ended_at=now()
    where user_id=p_user and mode='browser' and status in ('connecting','active') and ends_at<=now();
  if exists(select 1 from public.asikon_voice_sessions where user_id=p_user and mode='browser' and status in ('connecting','active')) then
    raise exception using errcode='P0001',message='VOICE_ALREADY_ACTIVE';
  end if;
  insert into public.asikon_voice_sessions(user_id,status,mode,ends_at,last_heartbeat_at,seconds_accounted)
    values(p_user,'active','browser',now()+make_interval(secs=>least(900,p_limit-v_used)),now(),0)
    returning * into v_session;
  return jsonb_build_object('session_id',v_session.id,'ends_at',v_session.ends_at,'remaining_seconds',p_limit-v_used);
end $$;

create function public.asikon_heartbeat_browser_voice(p_user uuid,p_session uuid,p_limit integer) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_session public.asikon_voice_sessions; v_day date; v_used integer; v_delta integer; v_now timestamptz:=clock_timestamp();
begin
  select * into v_session from public.asikon_voice_sessions
    where id=p_session and user_id=p_user and mode='browser' and status='active' for update;
  if not found then raise exception using errcode='P0001',message='VOICE_SESSION_NOT_ACTIVE'; end if;
  if v_session.ends_at<=v_now then
    update public.asikon_voice_sessions set status='ended',ended_at=v_now where id=p_session;
    raise exception using errcode='P0001',message='AI_VOICE_DAILY_LIMIT';
  end if;
  select (v_now at time zone coalesce(p.timezone,'UTC'))::date into v_day from public.asikon_profiles p where p.id=p_user;
  perform pg_advisory_xact_lock(hashtextextended('asikon-ai-usage:'||p_user::text||':'||v_day::text,0));
  insert into public.asikon_ai_usage(user_id,day) values(p_user,v_day) on conflict do nothing;
  select voice_seconds into v_used from public.asikon_ai_usage where user_id=p_user and day=v_day for update;
  v_delta:=greatest(0,least(30,floor(extract(epoch from (v_now-v_session.last_heartbeat_at)))::integer));
  if v_delta>=10 then
    v_used:=least(p_limit,v_used+v_delta);
    update public.asikon_ai_usage set voice_seconds=v_used,updated_at=v_now where user_id=p_user and day=v_day;
    update public.asikon_voice_sessions set last_heartbeat_at=v_now,seconds_accounted=seconds_accounted+v_delta where id=p_session;
  end if;
  if v_used>=p_limit then
    update public.asikon_voice_sessions set status='ended',ended_at=v_now where id=p_session;
  end if;
  return jsonb_build_object('remaining_seconds',greatest(0,p_limit-v_used),'voice_seconds',v_used,'active',v_used<p_limit);
end $$;

create function public.asikon_end_browser_voice(p_user uuid,p_session uuid,p_limit integer) returns jsonb
language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
  result:=public.asikon_heartbeat_browser_voice(p_user,p_session,p_limit);
  update public.asikon_voice_sessions set status='ended',ended_at=now()
    where id=p_session and user_id=p_user and mode='browser' and status='active';
  return result||jsonb_build_object('active',false);
end $$;
revoke all on function public.asikon_start_browser_voice(uuid,integer),public.asikon_heartbeat_browser_voice(uuid,uuid,integer),public.asikon_end_browser_voice(uuid,uuid,integer) from public,anon,authenticated;
grant execute on function public.asikon_start_browser_voice(uuid,integer),public.asikon_heartbeat_browser_voice(uuid,uuid,integer),public.asikon_end_browser_voice(uuid,uuid,integer) to service_role;

create function public.asikon_get_early_support_features(p_user uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  p public.asikon_profiles;
  v_clicks integer:=0; v_active integer:=0; v_sites integer:=0;
  v_submitted integer:=0; v_last integer:=-1;
  v_start timestamptz; v_end timestamptz;
begin
  select * into p from public.asikon_profiles where id=p_user;
  if not found then return jsonb_build_object('eligible',false); end if;
  v_start:=greatest(p.created_at,p.activity_tracking_started_at); v_end:=v_start+interval '28 days';
  if now()<v_end then return jsonb_build_object('eligible',false); end if;
  select count(*) into v_clicks from public.asikon_learning_activity a
    where a.user_id=p_user and a.event_type in ('click','open','resource_open')
      and a.created_at>=v_start and a.created_at<v_end;
  select count(distinct d.activity_day) into v_active from (
    select (a.created_at at time zone p.timezone)::date activity_day from public.asikon_learning_activity a
      where a.user_id=p_user and a.created_at>=v_start and a.created_at<v_end
    union
    select (a.created_at at time zone p.timezone)::date from public.asikon_attempts a
      where a.user_id=p_user and a.created_at>=v_start and a.created_at<v_end
    union
    select (c.completed_at at time zone p.timezone)::date from public.asikon_checkins c
      where c.user_id=p_user and c.status='completed' and c.completed_at>=v_start and c.completed_at<v_end
  ) d;
  select count(distinct a.resource_key) into v_sites from public.asikon_learning_activity a
    where a.user_id=p_user and a.event_type='resource_open' and a.created_at>=v_start and a.created_at<v_end;
  select (select count(*) from public.asikon_attempts a where a.user_id=p_user and a.created_at>=v_start and a.created_at<v_end)
       +(select count(*) from public.asikon_checkins c where c.user_id=p_user and c.status='completed' and c.completed_at>=v_start and c.completed_at<v_end)
    into v_submitted;
  select coalesce(max(floor(extract(epoch from (s.submitted_at-v_start))/86400)::integer),-1) into v_last from (
    select a.created_at submitted_at from public.asikon_attempts a where a.user_id=p_user and a.created_at>=v_start and a.created_at<v_end
    union all
    select c.completed_at from public.asikon_checkins c where c.user_id=p_user and c.status='completed' and c.completed_at>=v_start and c.completed_at<v_end
  ) s;
  return jsonb_build_object('eligible',true,'features',jsonb_build_object(
    'clicks',v_clicks,'active_days',v_active,'sites',v_sites,'submitted',v_submitted,'last_submission_day',v_last));
end $$;
create function public.asikon_log_early_support_signal(p_user uuid,p_score double precision,p_feature_version text,p_offer boolean) returns boolean
language plpgsql security definer set search_path='' as $fn$
declare v_study uuid; v_last timestamptz; v_show boolean:=false;
begin
  select study_id,last_support_offer_at into v_study,v_last from public.asikon_profiles where id=p_user;
  if p_offer and (v_last is null or v_last<now()-interval '7 days') then
    v_show:=true;
    update public.asikon_profiles set last_support_offer_at=now() where id=p_user;
  end if;
  if v_study is not null and exists(select 1 from public.asikon_profiles where id=p_user and study_consent_at is not null and study_withdrawn_at is null) then
    insert into public.asikon_research_events(study_id,event_type,signal_score,feature_version)
      values(v_study,'early_support_signal',jsonb_build_object('probability',p_score),p_feature_version);
    if v_show then
      insert into public.asikon_research_events(study_id,event_type,feature_version)
        values(v_study,'support_offer_shown',p_feature_version);
    end if;
  end if;
  return v_show;
end $fn$;
revoke all on function public.asikon_get_early_support_features(uuid),public.asikon_log_early_support_signal(uuid,double precision,text,boolean) from public,anon,authenticated;
grant execute on function public.asikon_get_early_support_features(uuid),public.asikon_log_early_support_signal(uuid,double precision,text,boolean) to service_role;

create function public.asikon_log_support_offer_accept() returns void
language plpgsql security definer set search_path='' as $$
declare v_study uuid;
begin
  select study_id into v_study from public.asikon_profiles
    where id=auth.uid() and study_consent_at is not null and study_withdrawn_at is null;
  if v_study is not null then
    insert into public.asikon_research_events(study_id,event_type) values(v_study,'support_offer_accepted');
  end if;
end $$;
revoke all on function public.asikon_log_support_offer_accept() from public,anon;
grant execute on function public.asikon_log_support_offer_accept() to authenticated;

create function public.asikon_set_study_consent(p_user uuid,p_version text) returns uuid
language plpgsql security definer set search_path='' as $$
declare v_id uuid:=gen_random_uuid();
begin
  if p_version is null or length(trim(p_version)) not between 1 and 60 then raise exception 'Study consent version required'; end if;
  update public.asikon_profiles set study_consent_at=now(),study_consent_version=p_version,
    study_withdrawn_at=null,study_id=v_id where id=p_user;
  if not found then raise exception 'Student profile unavailable'; end if;
  return v_id;
end $$;
revoke all on function public.asikon_set_study_consent(uuid,text) from public,anon,authenticated;
grant execute on function public.asikon_set_study_consent(uuid,text) to service_role;

create function public.asikon_withdraw_study_consent() returns void
language plpgsql security definer set search_path='' as $$
declare v_study uuid;
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  select study_id into v_study from public.asikon_profiles where id=auth.uid() for update;
  if v_study is not null then
    delete from public.asikon_research_events where study_id=v_study;
    delete from public.asikon_concept_predictions where study_id=v_study;
    delete from public.asikon_teacher_reviews where study_id=v_study;
    delete from public.asikon_blind_review_pairs where study_id=v_study;
    delete from asikon_private.asikon_research_reviewers where study_id=v_study;
    delete from asikon_private.asikon_research_dialogues where study_id=v_study;
  end if;
  update public.asikon_profiles set study_consent_at=null,study_consent_version=null,
    study_withdrawn_at=now(),study_id=null where id=auth.uid();
end $$;
revoke all on function public.asikon_withdraw_study_consent() from public,anon;
grant execute on function public.asikon_withdraw_study_consent() to authenticated;

create function public.asikon_create_blind_review_pair(
  p_report uuid,p_teacher uuid,p_reply_a text,p_provider_a text,p_model_a text,
  p_reply_b text,p_provider_b text,p_model_b text,p_prompt_version text
) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  r public.asikon_shared_reports;
  v_study uuid;
  v_pair uuid:=gen_random_uuid();
  v_reply_a uuid;
  v_reply_b uuid;
begin
  select * into r from public.asikon_shared_reports where id=p_report;
  if not found or not exists(
    select 1 from public.asikon_teacher_links l join public.asikon_teachers t on t.user_id=l.teacher_id
      where l.id=r.link_id and l.teacher_id=p_teacher and t.verified
  ) then raise exception 'Report is not shared with this verified teacher'; end if;
  select study_id into v_study from public.asikon_profiles
    where id=r.user_id and study_consent_at is not null and study_withdrawn_at is null;
  if v_study is null then raise exception 'Student study consent is required'; end if;
  insert into public.asikon_ai_replies(user_id,content,provider,model,prompt_version)
    values(r.user_id,p_reply_a,p_provider_a,p_model_a,p_prompt_version) returning id into v_reply_a;
  insert into public.asikon_ai_replies(user_id,content,provider,model,prompt_version)
    values(r.user_id,p_reply_b,p_provider_b,p_model_b,p_prompt_version) returning id into v_reply_b;
  insert into public.asikon_blind_review_pairs(id,report_id,student_user_id,teacher_id,study_id,candidate_a_content,candidate_b_content,prompt_version)
    values(v_pair,p_report,r.user_id,p_teacher,v_study,p_reply_a,p_reply_b,p_prompt_version);
  insert into asikon_private.asikon_blind_review_provenance(pair_id,candidate,ai_reply_id,provider,model,prompt_version)
    values(v_pair,'A',v_reply_a,p_provider_a,p_model_a,p_prompt_version),(v_pair,'B',v_reply_b,p_provider_b,p_model_b,p_prompt_version);
  insert into public.asikon_research_events(study_id,event_type,provider,model,prompt_version,reply_id)
    values(v_study,'blind_review_pair',p_provider_a,p_model_a,p_prompt_version,v_reply_a),
          (v_study,'blind_review_pair',p_provider_b,p_model_b,p_prompt_version,v_reply_b);
  return jsonb_build_object('id',v_pair,'candidate_a_content',p_reply_a,'candidate_b_content',p_reply_b);
end $$;
revoke all on function public.asikon_create_blind_review_pair(uuid,uuid,text,text,text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.asikon_create_blind_review_pair(uuid,uuid,text,text,text,text,text,text,text) to service_role;

create function public.asikon_validate_shared_ai_reply() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.ai_reply_id is not null and not exists(
    select 1 from public.asikon_ai_replies a where a.id=new.ai_reply_id and a.user_id=new.user_id
  ) then raise exception 'AI reply is not owned by this student'; end if;
  return new;
end $$;
drop trigger if exists asikon_shared_ai_reply_validate on public.asikon_shared_reports;
create trigger asikon_shared_ai_reply_validate before insert or update of ai_reply_id on public.asikon_shared_reports
  for each row execute function public.asikon_validate_shared_ai_reply();

create function public.asikon_set_teacher_review_provenance() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  v_reply public.asikon_ai_replies;
  v_study uuid;
  v_student uuid;
  v_reply_id uuid;
  v_pair_study uuid;
  v_provider text;
  v_model text;
  v_prompt text;
begin
  if new.blind_pair_id is not null then
    if new.blind_candidate not in ('A','B') then raise exception 'Choose candidate A or B'; end if;
    select p.student_user_id,p.study_id,p.pair_study_id,pro.ai_reply_id,pro.provider,pro.model,pro.prompt_version
      into v_student,v_study,v_pair_study,v_reply_id,v_provider,v_model,v_prompt
      from public.asikon_blind_review_pairs p
      join asikon_private.asikon_blind_review_provenance pro on pro.pair_id=p.id
      where p.id=new.blind_pair_id and p.report_id=new.report_id and p.teacher_id=new.teacher_id
        and p.student_user_id=new.user_id and pro.candidate=new.blind_candidate;
    if not found then raise exception 'Blind review pair is unavailable'; end if;
    new.ai_reply_id:=v_reply_id;new.provider:=v_provider;new.model:=v_model;new.prompt_version:=v_prompt;
    new.study_id:=v_study;new.pair_study_id:=v_pair_study;
  else
    select ai_reply_id into new.ai_reply_id from public.asikon_shared_reports
      where id=new.report_id and user_id=new.user_id;
    if new.ai_reply_id is not null then
      select * into v_reply from public.asikon_ai_replies where id=new.ai_reply_id and user_id=new.user_id;
      if not found then raise exception 'AI reply is unavailable'; end if;
      new.provider:=v_reply.provider;new.model:=v_reply.model;new.prompt_version:=v_reply.prompt_version;
    end if;
    select study_id into new.study_id from public.asikon_profiles
      where id=new.user_id and study_consent_at is not null and study_withdrawn_at is null;
  end if;
  if new.study_id is not null then
    insert into asikon_private.asikon_research_reviewers(study_id,teacher_id)
      values(new.study_id,new.teacher_id) on conflict do nothing;
    select reviewer_study_id into new.reviewer_study_id
      from asikon_private.asikon_research_reviewers
      where study_id=new.study_id and teacher_id=new.teacher_id;
  end if;
  return new;
end $$;
drop trigger if exists asikon_teacher_review_provenance on public.asikon_teacher_reviews;
create trigger asikon_teacher_review_provenance before insert on public.asikon_teacher_reviews
  for each row execute function public.asikon_set_teacher_review_provenance();

create function public.asikon_finish_ai_request(
  p_user uuid,p_request uuid,p_reply text,p_success boolean,
  p_provider text,p_model text,p_prompt_version text
) returns void
language plpgsql security definer set search_path='' as $$
declare r asikon_private.ai_requests; v_reply uuid; v_study uuid;
begin
  select * into strict r from asikon_private.ai_requests where user_id=p_user and request_id=p_request for update;
  if r.status<>'pending' then return; end if;
  if p_success then
    insert into public.asikon_ai_replies(user_id,content,provider,model,prompt_version)
      values(p_user,p_reply,p_provider,p_model,p_prompt_version) returning id into v_reply;
    insert into public.asikon_messages(user_id,session_id,role,content,ai_reply_id)
      values(p_user,r.session_id,'assistant',p_reply,v_reply);
    select study_id into v_study from public.asikon_profiles
      where id=p_user and study_consent_at is not null and study_withdrawn_at is null;
    if v_study is not null then
      insert into public.asikon_research_events(study_id,event_type,provider,model,prompt_version,reply_id)
        values(v_study,'ai_reply',p_provider,p_model,p_prompt_version,v_reply);
    end if;
  end if;
  update asikon_private.ai_requests set status=case when p_success then 'completed' else 'failed' end,
    reply=case when p_success then p_reply else 'The AI service could not complete this request.' end
    where user_id=p_user and request_id=p_request;
end $$;
drop function if exists public.asikon_finish_ai_request(uuid,uuid,text,boolean);
revoke all on function public.asikon_finish_ai_request(uuid,uuid,text,boolean,text,text,text) from public,anon,authenticated;
grant execute on function public.asikon_finish_ai_request(uuid,uuid,text,boolean,text,text,text) to service_role;

create view public.asikon_research_export as
  select study_id,null::uuid as dialogue_study_id,null::uuid as pair_study_id,
    event_type,provider,model,prompt_version,concept_key,bkt_prediction,running_prediction,
    null::boolean as target_correct,signal_score,feature_version,null::uuid as reviewer_study_id,
    null::text as candidate,null::smallint as identification,null::smallint as relevance,
    null::smallint as accuracy,null::smallint as personalization,null::smallint as safety,
    null::integer as total_score,created_at
  from public.asikon_research_events
  union all
  select study_id,dialogue_study_id,null::uuid as pair_study_id,
    'concept_prediction'::text,null::text,null::text,null::text,concept_key,
    bkt_probability,running_probability,target_correct,null::jsonb,null::text,null::uuid,null::text,
    null::smallint,null::smallint,null::smallint,null::smallint,null::smallint,null::integer,predicted_at
  from public.asikon_concept_predictions
  union all
  select study_id,null::uuid as dialogue_study_id,pair_study_id,
    'teacher_rating'::text,provider,model,prompt_version,null::text,null::double precision,
    null::double precision,null::boolean,null::jsonb,null::text,reviewer_study_id,blind_candidate,
    identification,relevance,accuracy,personalization,safety,total_score,created_at
  from public.asikon_teacher_reviews
  where study_id is not null and blind_pair_id is not null;
revoke all on public.asikon_research_export from public,anon,authenticated;
grant select on public.asikon_research_export to service_role;


-- Teacher UI reads a safe projection: blinded provider provenance remains hidden
-- until the study export is produced by a service-role operator.
revoke select on public.asikon_teacher_reviews from authenticated;
grant select (id,user_id,report_id,teacher_id,identification,relevance,accuracy,
  personalization,safety,total_score,feedback,created_at,blind_pair_id,blind_candidate)
  on public.asikon_teacher_reviews to authenticated;
create or replace view public.asikon_teacher_reviews_public
  with (security_invoker=true) as
  select id,user_id,report_id,teacher_id,identification,relevance,accuracy,
    personalization,safety,total_score,feedback,created_at,blind_pair_id,blind_candidate
  from public.asikon_teacher_reviews;
revoke all on public.asikon_teacher_reviews_public from public,anon;
grant select on public.asikon_teacher_reviews_public to authenticated;
