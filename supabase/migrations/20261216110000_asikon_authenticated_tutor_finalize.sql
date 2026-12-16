-- Allow a student to finalize only their own reserved tutor request.
-- This removes the chat workflow's dependency on a Cloudflare service-role secret.
create or replace function public.asikon_finish_ai_request(
  p_user uuid, p_request uuid, p_reply text, p_success boolean
) returns void
language plpgsql security definer set search_path='' as $$
declare
  r asikon_private.ai_requests;
begin
  if auth.uid() is distinct from p_user
     and coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Not authorized to finalize this tutor request';
  end if;

  select * into strict r from asikon_private.ai_requests
    where user_id=p_user and request_id=p_request for update;

  if r.status <> 'pending' then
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

revoke all on function public.asikon_finish_ai_request(uuid,uuid,text,boolean) from public, anon;
grant execute on function public.asikon_finish_ai_request(uuid,uuid,text,boolean) to authenticated, service_role;
