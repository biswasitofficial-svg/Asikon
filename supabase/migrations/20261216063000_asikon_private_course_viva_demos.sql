-- Admin uploads course_id/topic_id/question_id.mp3 (or intro.mp3 for a topic without MCQs).
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('asikon-viva-demos','asikon-viva-demos',false,5242880,array['audio/mpeg']);
create policy asikon_read_course_demo on storage.objects for select to authenticated
using (bucket_id='asikon-viva-demos' and (
  exists(select 1 from public.asikon_courses c where c.user_id=(select auth.uid())
    and c.id::text=(storage.foldername(name))[1])
  or exists(select 1 from public.asikon_course_enrollments e where e.user_id=(select auth.uid())
    and e.course_id::text=(storage.foldername(name))[1] and e.status in ('active','completed'))
));
