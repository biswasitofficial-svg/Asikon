-- Track request IDs only. Call audio and open-ended responses are not stored here.
alter table asikon_private.guided_calls add column turns uuid[] not null default '{}';

create function public.asikon_reserve_call_turn(p_call uuid,p_turn uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare reserved boolean;
begin
  update asikon_private.guided_calls set turns=array_append(turns,p_turn)
    where user_id=auth.uid() and request_id=p_call
      and started_at>now()-interval '15 minutes' and cardinality(turns)<30
      and p_turn is not null and not (p_turn=any(turns))
    returning true into reserved;
  return coalesce(reserved,false);
end $$;
revoke all on function public.asikon_reserve_call_turn(uuid,uuid) from public,anon;
grant execute on function public.asikon_reserve_call_turn(uuid,uuid) to authenticated;
