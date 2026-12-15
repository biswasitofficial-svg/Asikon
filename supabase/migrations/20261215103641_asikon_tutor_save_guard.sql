-- A successful finalization must represent a stored reply, including on retry.
create or replace function public.asikon_finish_ai_request(
  p_user uuid, p_request uuid, p_reply text, p_success boolean
) returns void
language plpgsql security definer set search_path='' as $$
declare
  r asikon_private.ai_requests;
begin
  select * into strict r from asikon_private.ai_requests
    where user_id=p_user and request_id=p_request for update;

  if r.status <> 'pending' then
    -- Ignore repeated cleanup. An identical completion is safe to acknowledge.
    if p_success and (r.status <> 'completed' or r.reply is distinct from p_reply) then
      raise exception 'Tutor request is no longer pending';
    end if;
    return;
  end if;

  if p_success then
    insert into public.asikon_messages(user_id,session_id,role,content)
      values(p_user,r.session_id,'assistant',p_reply);
  end if;
  update asikon_private.ai_requests
    set status=case when p_success then 'completed' else 'failed' end, reply=p_reply
    where user_id=p_user and request_id=p_request;
end $$;

revoke all on function public.asikon_finish_ai_request(uuid,uuid,text,boolean) from public,anon,authenticated;
grant execute on function public.asikon_finish_ai_request(uuid,uuid,text,boolean) to service_role;
