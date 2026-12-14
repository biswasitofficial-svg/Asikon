-- Recover tutor requests that could not save a reply.
-- Cleanup is lazy and scoped to the authenticated student; no scheduled job or
-- cross-account sweep is required.

create index if not exists asikon_ai_requests_pending_owner_age
  on asikon_private.ai_requests(user_id, created_at)
  where status = 'pending';

create or replace function public.asikon_chat_allowance() returns jsonb
language plpgsql security definer set search_path='' as $$
declare remaining_count integer;
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;

  update asikon_private.ai_requests
    set status='failed', reply='Request expired before a tutor reply was saved.'
    where user_id=auth.uid()
      and status='pending'
      and created_at < now() - interval '10 minutes';

  select greatest(0,20-count(*)) into remaining_count
    from asikon_private.ai_requests
    where user_id=auth.uid()
      and created_at >= date_trunc('day',now(),'UTC')
      and status <> 'failed';

  return jsonb_build_object(
    'remaining',coalesce(remaining_count,20),
    'reset_at',date_trunc('day',now(),'UTC') + interval '24 hours'
  );
end $$;

create or replace function public.asikon_begin_ai_request(
  p_request uuid,p_session uuid,p_content text
) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  r asikon_private.ai_requests;
  allowance jsonb;
begin
  if auth.uid() is null or length(trim(p_content)) not between 1 and 1500 then
    raise exception 'Invalid request';
  end if;
  if not exists(
    select 1 from public.asikon_conversation_sessions
    where id=p_session and user_id=auth.uid() and mode in ('tutor','academic')
  ) then raise exception 'Session unavailable'; end if;

  perform pg_advisory_xact_lock(hashtextextended('asikon:'||auth.uid()::text,0));
  allowance := public.asikon_chat_allowance();

  select * into r
    from asikon_private.ai_requests
    where user_id=auth.uid() and request_id=p_request;

  if r.request_id is not null and r.status <> 'failed' then
    return jsonb_build_object('status',r.status,'reply',r.reply);
  end if;

  if (allowance->>'remaining')::int = 0 then
    return jsonb_build_object('status','limited');
  end if;

  if (
    select count(*) from asikon_private.ai_requests
    where user_id=auth.uid()
      and created_at > now()-interval '10 minutes'
      and status <> 'failed'
  ) >= 18 then
    raise exception 'Please wait before sending more questions';
  end if;

  if r.request_id is not null then
    update asikon_private.ai_requests
      set status='pending',reply=null,created_at=now()
      where user_id=auth.uid() and request_id=p_request;
    return jsonb_build_object('status','new');
  end if;

  insert into asikon_private.ai_requests(user_id,request_id,session_id)
    values(auth.uid(),p_request,p_session);
  insert into public.asikon_messages(id,user_id,session_id,role,content)
    values(p_request,auth.uid(),p_session,'user',trim(p_content));
  return jsonb_build_object('status','new');
end $$;

-- This fallback can only fail the authenticated caller's own pending request.
-- It lets the Worker recover even when its privileged finalization credential
-- is temporarily rejected.
create or replace function public.asikon_fail_ai_request(p_request uuid)
returns boolean
language plpgsql security definer set search_path='' as $$
declare changed integer;
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  update asikon_private.ai_requests
    set status='failed',reply='The tutor could not save its reply.'
    where user_id=auth.uid()
      and request_id=p_request
      and status='pending';
  get diagnostics changed = row_count;
  return changed = 1;
end $$;

revoke all on function public.asikon_fail_ai_request(uuid) from public,anon;
grant execute on function public.asikon_fail_ai_request(uuid) to authenticated;
