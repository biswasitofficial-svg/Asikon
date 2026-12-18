-- Keep each approved report; existing date-keyed reviews remain visible.
create or replace function public.asikon_save_guided_review(p_call uuid,p_topic uuid,p_content text,p_task text)
returns void language plpgsql security definer set search_path='' as $$
declare study_day date; owner_id uuid := auth.uid();
begin
  select (c.started_at at time zone p.timezone)::date into study_day
    from asikon_private.guided_calls c join public.asikon_profiles p on p.id=c.user_id
    where c.user_id=owner_id and c.request_id=p_call;
  if study_day is null then raise exception 'Call unavailable'; end if;
  if p_topic is not null and not exists(select 1 from public.asikon_topics where id=p_topic and user_id=owner_id)
    then raise exception 'Topic unavailable'; end if;
  insert into public.asikon_notes(user_id,topic_id,source_key,content)
    values(owner_id,p_topic,'guided-'||study_day||':'||p_call,p_content)
    on conflict(user_id,source_key) do update set content=excluded.content,topic_id=excluded.topic_id;
  if nullif(trim(p_task),'') is not null then
    insert into public.asikon_tasks(user_id,topic_id,source_key,title,reason,expected_outcome,minutes,due_date)
      values(owner_id,p_topic,'guided-'||p_call,trim(p_task),'Daily tutor follow-up','Explain the idea on the next call',10,study_day+1)
      on conflict(user_id,source_key) do nothing;
  end if;
end $$;
revoke all on function public.asikon_save_guided_review(uuid,uuid,text,text) from public,anon;
grant execute on function public.asikon_save_guided_review(uuid,uuid,text,text) to authenticated;
