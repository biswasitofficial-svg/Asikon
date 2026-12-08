-- Additive Asikon-only schema. No shared Auth settings or other app tables change.
create table public.asikon_announcements (
 id uuid primary key default gen_random_uuid(), title text not null check(length(title) between 1 and 100),
 body text not null check(length(body) between 1 and 600), active boolean not null default false,
 created_at timestamptz not null default now()
);
alter table public.asikon_announcements enable row level security;
revoke all on public.asikon_announcements from public,anon,authenticated;
grant select on public.asikon_announcements to authenticated;
grant all on public.asikon_announcements to service_role;
create policy announcements_read on public.asikon_announcements for select to authenticated using(active);
insert into public.asikon_announcements(title,body,active) values
 ('Your study day, together','Home brings your plan, progress, check-ins and teacher feedback into one overview. Use the shortcuts to pick up where you left off.',true);

create table public.asikon_teachers (
 user_id uuid primary key references auth.users on delete cascade,
 display_name text not null check(length(display_name) between 1 and 80),
 verified boolean not null default false, created_at timestamptz not null default now()
);
alter table public.asikon_teachers enable row level security;
revoke all on public.asikon_teachers from public,anon,authenticated;
grant select on public.asikon_teachers to authenticated;
grant all on public.asikon_teachers to service_role;
create policy verified_teachers_read on public.asikon_teachers for select to authenticated using(verified);

create table public.asikon_teacher_links (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references public.asikon_profiles(id) on delete cascade,
 teacher_id uuid not null references public.asikon_teachers(user_id), consent_at timestamptz not null default now(),
 created_at timestamptz not null default now(), unique(user_id,teacher_id), check(user_id<>teacher_id)
);
alter table public.asikon_teacher_links enable row level security;
revoke all on public.asikon_teacher_links from public,anon,authenticated;
grant select,insert,delete on public.asikon_teacher_links to authenticated;
create policy links_read on public.asikon_teacher_links for select to authenticated using(user_id=(select auth.uid()) or teacher_id=(select auth.uid()));
create policy links_create on public.asikon_teacher_links for insert to authenticated with check(user_id=(select auth.uid()) and exists(select 1 from public.asikon_teachers t where t.user_id=teacher_id and t.verified));
create policy links_remove on public.asikon_teacher_links for delete to authenticated using(user_id=(select auth.uid()));

create table public.asikon_shared_reports (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references public.asikon_profiles(id) on delete cascade,
 link_id uuid not null references public.asikon_teacher_links(id) on delete cascade,
 content text not null check(length(content) between 10 and 4000), created_at timestamptz not null default now()
);
alter table public.asikon_shared_reports enable row level security;
revoke all on public.asikon_shared_reports from public,anon,authenticated;
grant select,insert,delete on public.asikon_shared_reports to authenticated;
create policy reports_read on public.asikon_shared_reports for select to authenticated using(user_id=(select auth.uid()) or exists(select 1 from public.asikon_teacher_links l join public.asikon_teachers t on t.user_id=l.teacher_id where l.id=link_id and l.teacher_id=(select auth.uid()) and t.verified));
create policy reports_share on public.asikon_shared_reports for insert to authenticated with check(user_id=(select auth.uid()) and exists(select 1 from public.asikon_teacher_links l where l.id=link_id and l.user_id=(select auth.uid())));
create policy reports_remove on public.asikon_shared_reports for delete to authenticated using(user_id=(select auth.uid()));

create table public.asikon_teacher_reviews (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references public.asikon_profiles(id) on delete cascade,
 report_id uuid not null references public.asikon_shared_reports(id) on delete cascade,
 teacher_id uuid not null references public.asikon_teachers(user_id),
 identification smallint not null check(identification between 0 and 2), relevance smallint not null check(relevance between 0 and 2),
 accuracy smallint not null check(accuracy between 0 and 2), personalization smallint not null check(personalization between 0 and 2), safety smallint not null check(safety between 0 and 2),
 total_score integer generated always as (identification+relevance+accuracy+personalization+safety) stored,
 feedback text not null check(length(feedback) between 3 and 2000), created_at timestamptz not null default now(), unique(report_id,teacher_id)
);
alter table public.asikon_teacher_reviews enable row level security;
revoke all on public.asikon_teacher_reviews from public,anon,authenticated;
grant select,insert on public.asikon_teacher_reviews to authenticated;
create policy reviews_read on public.asikon_teacher_reviews for select to authenticated using(user_id=(select auth.uid()) or (teacher_id=(select auth.uid()) and exists(select 1 from public.asikon_shared_reports r where r.id=report_id)));
create policy reviews_write on public.asikon_teacher_reviews for insert to authenticated with check(teacher_id=(select auth.uid()) and exists(select 1 from public.asikon_shared_reports r join public.asikon_teacher_links l on l.id=r.link_id join public.asikon_teachers t on t.user_id=l.teacher_id where r.id=report_id and r.user_id=asikon_teacher_reviews.user_id and l.teacher_id=(select auth.uid()) and t.verified));

create table public.asikon_voice_sessions (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references public.asikon_profiles(id) on delete cascade,
 status text not null default 'connecting' check(status in ('connecting','active','ended','failed')),
 summary text not null default '' check(length(summary)<=1200),
 summary_approved_at timestamptz, ends_at timestamptz not null default now()+interval '15 minutes',
 created_at timestamptz not null default now(), ended_at timestamptz
);
alter table public.asikon_voice_sessions enable row level security;
revoke all on public.asikon_voice_sessions from public,anon,authenticated;
grant select on public.asikon_voice_sessions to authenticated;
grant all on public.asikon_voice_sessions to service_role;
create policy voice_read_own on public.asikon_voice_sessions for select to authenticated using(user_id=(select auth.uid()));
create index asikon_voice_owner_time on public.asikon_voice_sessions(user_id,created_at desc);
create index asikon_reviews_owner_time on public.asikon_teacher_reviews(user_id,created_at desc);
create index asikon_reports_link on public.asikon_shared_reports(link_id);
create index asikon_links_teacher on public.asikon_teacher_links(teacher_id);
create index asikon_reviews_report on public.asikon_teacher_reviews(report_id);

create function public.asikon_reserve_voice(p_user uuid) returns public.asikon_voice_sessions
language plpgsql security invoker set search_path='' as $$
declare result public.asikon_voice_sessions;
begin
 perform pg_advisory_xact_lock(hashtextextended('asikon-voice:'||p_user::text,0));
 update public.asikon_voice_sessions set status='ended',ended_at=now() where user_id=p_user and status in ('connecting','active') and ends_at<=now();
 if exists(select 1 from public.asikon_voice_sessions where user_id=p_user and status in ('connecting','active')) then raise exception 'A voice session is already active'; end if;
 if (select count(*) from public.asikon_voice_sessions where user_id=p_user and created_at>=date_trunc('day',now()))>=10 then raise exception 'Daily voice session limit reached'; end if;
 insert into public.asikon_voice_sessions(user_id) values(p_user) returning * into result;
 return result;
end $$;
revoke all on function public.asikon_reserve_voice(uuid) from public,anon,authenticated;
grant execute on function public.asikon_reserve_voice(uuid) to service_role;

create function public.asikon_home_summary() returns jsonb
language plpgsql stable security invoker set search_path='' as $$
declare uid uuid:=auth.uid(); tz text; today date; result jsonb;
begin
 if uid is null then raise exception 'Sign in required'; end if;
 select timezone into tz from public.asikon_profiles where id=uid;
 if tz is null then return jsonb_build_object('profile',null); end if;
 today:=(now() at time zone tz)::date;
 result:=jsonb_build_object(
  'today_total',(select count(*) from public.asikon_tasks where user_id=uid and due_date=today),
  'today_completed',(select count(*) from public.asikon_tasks where user_id=uid and due_date=today and status='completed'),
  'completed_tasks',(select count(*) from public.asikon_tasks where user_id=uid and status='completed'),
  'weekly_active_days',(select count(distinct (created_at at time zone tz)::date) from public.asikon_activity_events where user_id=uid and kind<>'legacy_import' and (created_at at time zone tz)::date between today-6 and today),
  'today_focus_minutes',(select coalesce(sum(duration_seconds)/60,0) from public.asikon_focus_sessions where user_id=uid and local_date=today),
  'next_tasks',coalesce((select jsonb_agg(to_jsonb(t)) from (select * from public.asikon_tasks where user_id=uid and status<>'completed' and due_date<=today order by due_date,created_at limit 3)t),'[]'::jsonb),
  'upcoming',coalesce((select jsonb_agg(to_jsonb(t)) from (select * from public.asikon_tasks where user_id=uid and status<>'completed' and due_date>today order by due_date,created_at limit 3)t),'[]'::jsonb)
 );
 return jsonb_build_object('profile',(select to_jsonb(p) from public.asikon_profiles p where id=uid),'home_summary',result,
  'checkins',coalesce((select jsonb_agg(to_jsonb(c)) from (select * from public.asikon_checkins where user_id=uid and (local_date=today or status='draft') order by created_at desc limit 2)c),'[]'::jsonb),
  'teacher_reviews',coalesce((select jsonb_agg(to_jsonb(r)) from (select * from public.asikon_teacher_reviews where user_id=uid order by created_at desc limit 1)r),'[]'::jsonb),
  'call_preferences',coalesce((select jsonb_agg(to_jsonb(p)) from public.asikon_call_preferences p where user_id=uid),'[]'::jsonb),
  'announcements',coalesce((select jsonb_agg(to_jsonb(a)) from (select * from public.asikon_announcements where active order by created_at desc limit 2)a),'[]'::jsonb));
end $$;
revoke all on function public.asikon_home_summary() from public,anon;
grant execute on function public.asikon_home_summary() to authenticated;

create table public.asikon_call_preferences (
 user_id uuid primary key references public.asikon_profiles(id) on delete cascade,
 enabled boolean not null default false, consent_at timestamptz not null default now(), created_at timestamptz not null default now()
);
alter table public.asikon_call_preferences enable row level security;
revoke all on public.asikon_call_preferences from public,anon,authenticated;
grant select,insert,update on public.asikon_call_preferences to authenticated;
create policy call_preferences_own on public.asikon_call_preferences for all to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));

create index asikon_reviews_teacher on public.asikon_teacher_reviews(teacher_id);
create index asikon_reports_owner on public.asikon_shared_reports(user_id);
