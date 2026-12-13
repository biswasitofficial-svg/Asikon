-- Chat and calls have independent UTC-day allowances across devices.
create function public.asikon_chat_allowance() returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('remaining', greatest(0,20-count(*)),
    'reset_at', date_trunc('day',now(),'UTC') + interval '24 hours')
  from asikon_private.ai_requests
  where user_id=auth.uid() and created_at >= date_trunc('day',now(),'UTC');
$$;
create or replace function public.asikon_begin_ai_request(p_request uuid,p_session uuid,p_content text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare r asikon_private.ai_requests; begin
  if auth.uid() is null or length(trim(p_content)) not between 1 and 1500 then raise exception 'Invalid request'; end if;
  if not exists(select 1 from public.asikon_conversation_sessions where id=p_session and user_id=auth.uid() and mode in ('tutor','academic')) then raise exception 'Session unavailable'; end if;
  perform pg_advisory_xact_lock(hashtextextended('asikon:'||auth.uid()::text,0));
  select * into r from asikon_private.ai_requests where user_id=auth.uid() and request_id=p_request;
  if r.request_id is not null then return jsonb_build_object('status',r.status,'reply',r.reply); end if;
  if (public.asikon_chat_allowance()->>'remaining')::int = 0 then
    return jsonb_build_object('status','limited');
  end if;
  if (select count(*) from asikon_private.ai_requests where user_id=auth.uid() and created_at>now()-interval '10 minutes')>=18 then raise exception 'Please wait before sending more questions'; end if;
  insert into asikon_private.ai_requests(user_id,request_id,session_id) values(auth.uid(),p_request,p_session);
  insert into public.asikon_messages(id,user_id,session_id,role,content) values(p_request,auth.uid(),p_session,'user',trim(p_content));
  return jsonb_build_object('status','new');
end $$;

create table asikon_private.guided_calls(
  user_id uuid not null references auth.users on delete cascade,
  call_day date not null, request_id uuid not null, started_at timestamptz not null default now(),
  primary key(user_id, call_day), unique(user_id,request_id)
);
create function public.asikon_start_guided_call(p_request uuid) returns timestamptz
language plpgsql security definer set search_path='' as $$
declare started timestamptz;
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  insert into asikon_private.guided_calls(user_id,call_day,request_id)
    values(auth.uid(),(now() at time zone 'UTC')::date,p_request) on conflict do nothing;
  select started_at into started from asikon_private.guided_calls where user_id=auth.uid() and request_id=p_request;
  if started is null then raise exception 'Daily call already used. Available after 00:00 UTC.'; end if;
  return started;
end $$;
revoke all on function public.asikon_chat_allowance(),public.asikon_start_guided_call(uuid) from public,anon;
grant execute on function public.asikon_chat_allowance(),public.asikon_start_guided_call(uuid) to authenticated;
