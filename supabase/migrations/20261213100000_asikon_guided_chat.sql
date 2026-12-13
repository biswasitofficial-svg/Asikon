-- A server-authored reply can be saved without giving the browser a service key.
alter table asikon_private.guided_calls add foreign key(user_id) references public.asikon_profiles(id) on delete cascade;

create function public.asikon_guided_chat(p_request uuid, p_session uuid, p_content text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare reservation jsonb; question public.asikon_practice_questions; reply text;
  previous text; bn boolean := p_content ~ '[ঀ-৿]';
begin
  reservation := public.asikon_begin_ai_request(p_request,p_session,p_content);
  if reservation->>'status' <> 'new' then return reservation; end if;
  select q.* into question from public.asikon_conversation_sessions s
    join public.asikon_topics t on t.user_id=s.user_id and t.id=s.topic_id
    join public.asikon_practice_questions q on q.practice_key=t.practice_key
    where s.id=p_session and s.user_id=auth.uid() order by q.id limit 1;
  select content into previous from public.asikon_messages
    where user_id=auth.uid() and session_id=p_session and role='assistant'
    order by created_at desc limit 1;
  if question.id is null then
    reply := case when bn then 'একটি বিষয় বেছে নিন। কোন ধাপ বুঝতে অসুবিধা হচ্ছে? অনুশীলনে গিয়ে টপিক বাছলে প্রশ্ন ও ইঙ্গিত পাবেন।'
      else 'Choose your study topic in Guided practice to get a question and a hint. Which step do you find difficult?' end;
  elsif previous is not null and strpos(previous,question.prompt)>0 then
    reply := question.hint || case when bn then ' অনুশীলন খুলে উত্তর যাচাই করুন।' else ' Open Guided practice to check your answer.' end;
  else reply := question.prompt;
  end if;
  reply := (case when bn then 'গাইডেড অনুশীলন · ' else 'Guided practice · ' end) || reply;
  perform public.asikon_finish_ai_request(auth.uid(),p_request,reply,true);
  return jsonb_build_object('status','completed','reply',reply);
end $$;
revoke all on function public.asikon_guided_chat(uuid,uuid,text) from public,anon;
grant execute on function public.asikon_guided_chat(uuid,uuid,text) to authenticated;
