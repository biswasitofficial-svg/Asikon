-- Only Asikon objects are changed in this shared project.
create index asikon_topics_owner_course on public.asikon_topics(user_id,course_id);
create index asikon_tasks_owner_topic on public.asikon_tasks(user_id,topic_id);
create index asikon_sessions_owner_topic on public.asikon_conversation_sessions(user_id,topic_id);
create index asikon_checkins_owner_topic on public.asikon_checkins(user_id,topic_id);
create index asikon_notes_owner_topic on public.asikon_notes(user_id,topic_id);
create index asikon_attempts_question on public.asikon_attempts(question_id);
