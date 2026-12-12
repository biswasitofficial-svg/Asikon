-- Additive Asikon-only AI quota and consent-gated research tables.
create table if not exists public.asikon_ai_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  chat_count integer not null default 0 check (chat_count >= 0),
  voice_seconds integer not null default 0 check (voice_seconds >= 0),
  primary key (user_id, day)
);
alter table public.asikon_ai_usage enable row level security;
create policy "Users read own AI usage" on public.asikon_ai_usage for select to authenticated using (auth.uid() = user_id);
revoke insert, update, delete on public.asikon_ai_usage from anon, authenticated;
grant select on public.asikon_ai_usage to authenticated;
create or replace function public.asikon_reserve_ai_usage(p_user uuid, p_kind text, p_chat_limit integer default 40, p_voice_limit_seconds integer default 900, p_voice_seconds integer default 900)
returns jsonb language plpgsql security definer set search_path=public as $$
declare v_day date := (now() at time zone 'Asia/Dhaka')::date; v_row public.asikon_ai_usage%rowtype;
begin
 if p_user is null then raise exception 'User required'; end if;
 if p_kind not in ('chat','voice') then raise exception 'Invalid usage kind'; end if;
 insert into public.asikon_ai_usage(user_id,day) values(p_user,v_day) on conflict do nothing;
 select * into v_row from public.asikon_ai_usage where user_id=p_user and day=v_day for update;
 if p_kind='chat' then
   if v_row.chat_count >= greatest(0,p_chat_limit) then return jsonb_build_object('allowed',false,'chat_count',v_row.chat_count,'voice_seconds',v_row.voice_seconds); end if;
   update public.asikon_ai_usage set chat_count=chat_count+1 where user_id=p_user and day=v_day returning * into v_row;
 else
   if v_row.voice_seconds + greatest(0,p_voice_seconds) > greatest(0,p_voice_limit_seconds) then return jsonb_build_object('allowed',false,'chat_count',v_row.chat_count,'voice_seconds',v_row.voice_seconds); end if;
   update public.asikon_ai_usage set voice_seconds=voice_seconds+greatest(0,p_voice_seconds) where user_id=p_user and day=v_day returning * into v_row;
 end if;
 return jsonb_build_object('allowed',true,'chat_count',v_row.chat_count,'voice_seconds',v_row.voice_seconds);
end $$;
revoke all on function public.asikon_reserve_ai_usage(uuid,text,integer,integer,integer) from public, anon, authenticated;
grant execute on function public.asikon_reserve_ai_usage(uuid,text,integer,integer,integer) to service_role;

create table if not exists public.asikon_research_consent (
 user_id uuid primary key references auth.users(id) on delete cascade,
 consented boolean not null default false,
 study_id uuid not null default gen_random_uuid(),
 consented_at timestamptz,
 withdrawn_at timestamptz
);
alter table public.asikon_research_consent enable row level security;
drop policy if exists "Users manage own research consent" on public.asikon_research_consent;
create policy "Users read own research consent" on public.asikon_research_consent for select to authenticated using(auth.uid()=user_id);
create policy "Users insert own research consent" on public.asikon_research_consent for insert to authenticated with check(auth.uid()=user_id);
create policy "Users update own research consent" on public.asikon_research_consent for update to authenticated using(auth.uid()=user_id) with check(auth.uid()=user_id);
revoke delete on public.asikon_research_consent from authenticated,anon;
revoke all on public.asikon_research_consent from anon, authenticated;
grant select on public.asikon_research_consent to authenticated;
grant insert(user_id,consented,consented_at,withdrawn_at) on public.asikon_research_consent to authenticated;
grant update(user_id,consented,consented_at,withdrawn_at) on public.asikon_research_consent to authenticated;
grant all on public.asikon_research_consent to service_role;
create table if not exists public.asikon_research_logs (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 study_id uuid not null, provider text not null, model text not null, prompt_version text not null,
 created_at timestamptz not null default now(), reply_id uuid, concept_predictions jsonb, signal_score double precision
);
alter table public.asikon_research_logs enable row level security;
create policy "Users read own research logs" on public.asikon_research_logs for select to authenticated using(auth.uid()=user_id);
revoke insert, update, delete on public.asikon_research_logs from anon, authenticated;
grant select on public.asikon_research_logs to authenticated;
grant all on public.asikon_research_logs to service_role;
create table if not exists public.asikon_teacher_reviews (
 id uuid primary key default gen_random_uuid(), reply_id uuid not null, teacher_id uuid not null references auth.users(id),
 student_study_id uuid, provider text not null, model text not null, prompt_version text not null,
 blind_pair_id uuid, blind_model_key text, identification smallint check(identification between 0 and 2),
 relevance smallint check(relevance between 0 and 2), accuracy smallint check(accuracy between 0 and 2),
 personalization smallint check(personalization between 0 and 2), safety smallint check(safety between 0 and 2),
 feedback text, created_at timestamptz not null default now()
);
alter table public.asikon_teacher_reviews
 add column if not exists reply_id uuid,
 add column if not exists student_study_id uuid,
 add column if not exists provider text,
 add column if not exists model text,
 add column if not exists prompt_version text,
 add column if not exists blind_pair_id uuid,
 add column if not exists blind_model_key text;

create or replace function public.asikon_fill_teacher_review_ai_provenance()
returns trigger language plpgsql security definer set search_path=public as $provenance$
begin
 if new.reply_id is not null then
  select provider,model,prompt_version,study_id
   into new.provider,new.model,new.prompt_version,new.student_study_id
   from public.asikon_research_logs where reply_id=new.reply_id
   order by created_at desc limit 1;
 end if;
 return new;
end;
$provenance$;
drop trigger if exists asikon_teacher_review_ai_provenance on public.asikon_teacher_reviews;
create trigger asikon_teacher_review_ai_provenance
 before insert or update of reply_id on public.asikon_teacher_reviews
 for each row execute function public.asikon_fill_teacher_review_ai_provenance();
revoke all on function public.asikon_fill_teacher_review_ai_provenance() from public, anon, authenticated;
alter table public.asikon_teacher_reviews enable row level security;
-- Preserve the existing verified-teacher/report-linked RLS policies on asikon_teacher_reviews.
-- Research review UI must reuse that authorization path; do not add broad teacher-only policies.
create or replace function public.asikon_withdraw_research()
returns void language plpgsql security definer set search_path=public as $withdraw$
declare v_study_id uuid;
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 select study_id into v_study_id from public.asikon_research_consent where user_id=auth.uid();
 delete from public.asikon_teacher_reviews where student_study_id=v_study_id;
 delete from public.asikon_research_logs where user_id=auth.uid();
 update public.asikon_research_consent set consented=false,withdrawn_at=now() where user_id=auth.uid();
end;
$withdraw$;
revoke all on function public.asikon_withdraw_research() from public,anon;
grant execute on function public.asikon_withdraw_research() to authenticated;


create table if not exists public.asikon_concept_predictions (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 concept_id text not null,
 source_type text not null check(source_type in ('practice','checkin')),
 source_id text not null,
 source_step integer not null default 0,
 predicted_bkt double precision not null check(predicted_bkt between 0 and 1),
 predicted_running_rate double precision not null check(predicted_running_rate between 0 and 1),
 correct boolean,
 predicted_at timestamptz not null default now(),
 answered_at timestamptz,
 unique(user_id,source_type,source_id,source_step)
);
alter table public.asikon_concept_predictions enable row level security;
grant select,insert,update,delete on public.asikon_concept_predictions to authenticated;
create policy "Students manage own concept predictions" on public.asikon_concept_predictions
 for all to authenticated using(auth.uid()=user_id) with check(auth.uid()=user_id);
