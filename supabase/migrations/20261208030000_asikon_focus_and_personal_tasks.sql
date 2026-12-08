create table if not exists public.asikon_focus_sessions (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.asikon_profiles(id) on delete cascade,
 duration_seconds integer not null check(duration_seconds between 1 and 7200),
 started_at timestamptz not null, completed_at timestamptz not null default now(),
 local_date date not null, source_key text not null, created_at timestamptz not null default now(),
 unique(user_id,source_key)
);
comment on table public.asikon_focus_sessions is 'Student-recorded focus timer sessions. Self-reported timer activity, not proof of attendance or learning outcome.';
alter table public.asikon_focus_sessions enable row level security;
revoke all on public.asikon_focus_sessions from anon,authenticated;
grant select,insert on public.asikon_focus_sessions to authenticated;
drop policy if exists asikon_focus_sessions_read_own on public.asikon_focus_sessions;
create policy asikon_focus_sessions_read_own on public.asikon_focus_sessions for select to authenticated using((select auth.uid())=user_id);
drop policy if exists asikon_focus_sessions_insert_own on public.asikon_focus_sessions;
create policy asikon_focus_sessions_insert_own on public.asikon_focus_sessions for insert to authenticated with check((select auth.uid())=user_id);
create index asikon_focus_sessions_owner_day on public.asikon_focus_sessions(user_id,local_date desc,started_at desc);
create or replace function public.asikon_add_personal_task(p_title text,p_due_date date,p_minutes integer,p_topic uuid default null)
returns public.asikon_tasks language plpgsql security definer set search_path='' as $$
declare t public.asikon_tasks;
begin
 if auth.uid() is null then raise exception 'Sign in required'; end if;
 if length(trim(p_title)) not between 3 and 240 then raise exception 'Task title must contain 3 to 240 characters'; end if;
 if p_due_date is null then raise exception 'Choose a due date'; end if;
 if p_minutes not between 1 and 180 then raise exception 'Minutes must be between 1 and 180'; end if;
 if p_topic is not null and not exists(select 1 from public.asikon_topics where id=p_topic and user_id=auth.uid()) then raise exception 'Topic unavailable'; end if;
 insert into public.asikon_tasks(user_id,topic_id,title,reason,expected_outcome,minutes,due_date,status,source_key)
 values(auth.uid(),p_topic,trim(p_title),'Added by you','Complete this task and reflect on what you learned.',p_minutes,p_due_date,'planned','personal:'||gen_random_uuid()::text) returning * into t;
 return t;
end $$;
create or replace function public.asikon_remove_personal_task(p_id uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'Sign in required'; end if;
 delete from public.asikon_tasks where id=p_id and user_id=auth.uid() and source_key like 'personal:%';
 if not found then raise exception 'Personal task unavailable'; end if;
end $$;
revoke all on function public.asikon_add_personal_task(text,date,integer,uuid),public.asikon_remove_personal_task(uuid) from public,anon;
grant execute on function public.asikon_add_personal_task(text,date,integer,uuid),public.asikon_remove_personal_task(uuid) to authenticated;
