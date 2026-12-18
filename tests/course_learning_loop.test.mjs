import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "../docs/node_modules/@electric-sql/pglite/dist/index.js";

const ids = {
  student: "11111111-1111-4111-8111-111111111111",
  second: "22222222-2222-4222-8222-222222222222",
  admin: "44444444-4444-4444-8444-444444444444",
  course: "88888888-8888-4888-8888-888888888888",
  module: "99999999-9999-4999-8999-999999999999",
  topic: "aaaaaaaa-1111-4111-8111-111111111111",
  lesson: "bbbbbbbb-2222-4222-8222-222222222222",
  quiz: "cccccccc-3333-4333-8333-333333333333",
  question1: "dddddddd-4444-4444-8444-444444444441",
  question2: "dddddddd-4444-4444-8444-444444444442",
  prompt: "eeeeeeee-5555-4555-8555-555555555555",
  session1: "ffffffff-6666-4666-8666-666666666661",
  session2: "ffffffff-6666-4666-8666-666666666662",
  viva1: "11111111-aaaa-4aaa-8aaa-111111111111",
  viva2: "22222222-aaaa-4aaa-8aaa-222222222222",
  viva3: "33333333-aaaa-4aaa-8aaa-333333333333",
  viva4: "44444444-aaaa-4aaa-8aaa-444444444444",
};

const migration = (name) => readFile(
  new URL("../supabase/migrations/" + name + ".sql", import.meta.url),
  "utf8",
);

async function fixture() {
  const db = new PGlite();
  await db.exec([
    "create role anon;",
    "create role authenticated;",
    "create role service_role bypassrls;",
    "create schema auth;",
    "create table auth.users(id uuid primary key);",
    "create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;",
    "grant usage on schema auth to authenticated;",
    "grant execute on function auth.uid() to authenticated;",
    "create table public.asikon_profiles(id uuid primary key references auth.users(id) on delete cascade, timezone text not null default 'UTC');",
    "create table public.asikon_teachers(user_id uuid primary key references auth.users(id), display_name text not null, verified boolean not null default false);",
    "create table public.asikon_courses(id uuid primary key,user_id uuid,title text);",
    "create table public.asikon_topics(id uuid primary key,user_id uuid,course_id uuid,title text);",
    "insert into auth.users values ('" + ids.student + "'),('" + ids.second + "'),('" + ids.admin + "');",
    "insert into public.asikon_profiles(id,timezone) values ('" + ids.student + "','Asia/Dhaka'),('" + ids.second + "','Asia/Dhaka'),('" + ids.admin + "','UTC');",
  ].join("\n"));

  await db.exec(await migration("20261210045853_asikon_course_catalog_foundation"));
  await db.exec(await migration("20261210045856_asikon_course_catalog_seed_categories"));
  await db.exec(await migration("20261210050304_asikon_course_helper_functions_private"));
  await db.exec(await migration("20261210051135_asikon_course_catalog_planned_status"));
  await db.exec(await migration("20261210100000_asikon_course_enrollment_marketplace"));
  await db.exec(await migration("20261215180000_asikon_course_learning_assessments"));
  await db.exec(await migration("20261215180100_asikon_course_assessment_hardening"));

  const q = (sql,args=[]) => db.query(sql,args);
  await q("insert into public.asikon_platform_roles(user_id,role,grant_source) values ($1,'admin','system')",[ids.admin]);
  const category = await q("select id from public.asikon_course_categories where slug='programming' limit 1");
  const categoryId = category.rows[0].id;

  await q(
    "insert into public.asikon_platform_courses(id,slug,category_id,owner_id,level,language_mode,status,visibility,regular_price_paisa,estimated_minutes) values ($1,'binary-systems-demo',$2,$3,'beginner','both','draft','public',0,45)",
    [ids.course,categoryId,ids.admin],
  );
  await q(
    "insert into public.asikon_course_localizations(course_id,locale,title,summary,description,learning_outcomes) values ($1,'en','Binary Number Systems','Learn how computers represent numbers.','A short bilingual lesson on binary representation.','[\"Explain base two\",\"Convert a simple binary number\"]'::jsonb),($1,'bn','দ্বিমিক সংখ্যা পদ্ধতি','কম্পিউটার কীভাবে সংখ্যা প্রকাশ করে শিখুন।','দ্বিমিক সংখ্যা প্রকাশের একটি সংক্ষিপ্ত দ্বিভাষিক পাঠ।','[\"বেস দুই ব্যাখ্যা\",\"সহজ দ্বিমিক সংখ্যা রূপান্তর\"]'::jsonb)",
    [ids.course],
  );
  await q("insert into public.asikon_course_modules(id,course_id,slug,sort_order) values ($1,$2,'number-representation',1)",[ids.module,ids.course]);
  await q("insert into public.asikon_course_module_localizations(module_id,locale,title) values ($1,'en','Number Representation'),($1,'bn','সংখ্যা প্রকাশ')",[ids.module]);
  await q("insert into public.asikon_course_topics(id,course_id,module_id,slug,sort_order) values ($1,$2,$3,'binary-number-systems',1)",[ids.topic,ids.course,ids.module]);
  await q("insert into public.asikon_course_topic_localizations(topic_id,locale,title,description) values ($1,'en','Binary Number Systems','Understand base two and place values.'),($1,'bn','দ্বিমিক সংখ্যা পদ্ধতি','বেস দুই ও স্থানীয় মান বুঝুন।')",[ids.topic]);
  await q(
    "insert into public.asikon_course_lessons(id,course_id,topic_id,slug,lesson_type,estimated_minutes) values ($1,$2,$3,'binary-basics','reading',15)",
    [ids.lesson,ids.course,ids.topic],
  );
  await q(
    "insert into public.asikon_course_lesson_localizations(lesson_id,locale,title,instructions,content,expected_outcome) values ($1,'en','Binary Basics','Read the lesson and work through the example.','Binary is a base two number system. It uses only zero and one. Each position has a place value that is a power of two.','Explain binary digits and place values.'),($1,'bn','দ্বিমিকের ভিত্তি','পাঠটি পড়ুন এবং উদাহরণটি সমাধান করুন।','দ্বিমিক হলো বেস দুই সংখ্যা পদ্ধতি। এতে শুধু শূন্য ও এক ব্যবহৃত হয়। প্রতিটি অবস্থানের স্থানীয় মান দুইয়ের ঘাত।','দ্বিমিক অঙ্ক ও স্থানীয় মান ব্যাখ্যা করুন।')",
    [ids.lesson],
  );
  await q(
    "insert into public.asikon_course_quizzes(id,course_id,topic_id,topic_title_snapshot,title,duration_seconds,status) values ($1,$2,$3,'Binary Number Systems','Binary Basics Check',600,'published')",
    [ids.quiz,ids.course,ids.topic],
  );
  const options1 = JSON.stringify([{id:"A",text:"Base two"},{id:"B",text:"Base eight"},{id:"C",text:"Base ten"}]);
  const options2 = JSON.stringify([{id:"A",text:"0 and 1"},{id:"B",text:"1 and 2"},{id:"C",text:"0 through 9"}]);
  await q(
    "insert into public.asikon_course_quiz_questions(id,quiz_id,course_id,topic_id,topic_title_snapshot,lesson_id,lesson_title_snapshot,prompt,options,explanation,points,sort_order) values ($1,$2,$3,$4,'Binary Number Systems',$5,'Binary Basics','What base does binary use?',$6::jsonb,'Binary is base two.',1,1),($7,$2,$3,$4,'Binary Number Systems',$5,'Binary Basics','Which digits are used in binary?',$8::jsonb,'Binary uses zero and one.',1,2)",
    [ids.question1,ids.quiz,ids.course,ids.topic,ids.lesson,options1,ids.question2,options2],
  );
  await q("insert into asikon_private.asikon_course_quiz_answer_keys(question_id,correct_option) values ($1,'A'),($2,'A')",[ids.question1,ids.question2]);
  await q(
    "insert into public.asikon_course_viva_prompts(id,course_id,topic_id,topic_title_snapshot,learning_objective,prompt_en,prompt_bn,status) values ($1,$2,$3,'Binary Number Systems','Explain base two representation and binary place values.','Explain how binary digits represent numbers and how place values work.','দ্বিমিক অঙ্ক কীভাবে সংখ্যা প্রকাশ করে এবং স্থানীয় মান কীভাবে কাজ করে ব্যাখ্যা করুন।','published')",
    [ids.prompt,ids.course,ids.topic],
  );
  await q(
    "insert into asikon_private.asikon_course_viva_rubrics(prompt_id,required_terms,partial_terms,min_transcript_chars,feedback_correct_en,feedback_correct_bn,feedback_partial_en,feedback_partial_bn,feedback_incorrect_en,feedback_incorrect_bn,feedback_uncertain_en,feedback_uncertain_bn) values ($1,ARRAY['binary','base 2','place value','zero','one'],ARRAY['bit','power of two'],15,'Good explanation. You covered the required ideas.','ভালো ব্যাখ্যা। প্রয়োজনীয় ধারণাগুলো এসেছে।','Partly correct. Review the missing concepts.','আংশিক সঠিক। বাদ পড়া ধারণাগুলো আবার দেখুন।','The core idea is missing. Revisit the lesson.','মূল ধারণাটি আসেনি। পাঠটি আবার পড়ুন।','There is not enough clear speech to assess.','মূল্যায়নের জন্য যথেষ্ট স্পষ্ট বক্তব্য পাওয়া যায়নি।')",
    [ids.prompt],
  );
  await q("update public.asikon_platform_courses set status='published',visibility='public',published_at=now() where id=$1",[ids.course]);
  return {db,q,categoryId};
}

async function asUser(db,id) {
  await db.exec("reset role; set role authenticated; select set_config('request.jwt.claim.sub','" + id + "',false);");
}

test("course publication requires lessons, answer-keyed MCQs and a viva rubric", async () => {
  const {db,q,categoryId}=await fixture();
  const incomplete="77777777-7777-4777-8777-777777777777";
  await q(
    "insert into public.asikon_platform_courses(id,slug,category_id,owner_id,level,language_mode,status,visibility,regular_price_paisa) values($1,'incomplete-demo',$2,$3,'beginner','both','draft','public',0)",
    [incomplete,categoryId,ids.admin],
  );
  await assert.rejects(
    q("update public.asikon_platform_courses set status='published',published_at=now() where id=$1",[incomplete]),
    /Course publication blocked/,
  );
  const ready=await q("select asikon_private.course_has_complete_learning_content($1) as ready",[ids.course]);
  assert.equal(ready.rows[0].ready,true);
  await db.close();
});

test("server MCQ scoring, autosave, timer, multi-tab protection and quiz deletion history", async () => {
  const {db,q}=await fixture();
  await asUser(db,ids.student);
  await q("insert into public.asikon_course_enrollments(user_id,course_id,status,progress_percent) values($1,$2,'active',0)",[ids.student,ids.course]);

  const start=(request)=>q("select * from public.asikon_course_quiz_start($1,$2)",[request,ids.quiz]);
  const first=await start(ids.session1);
  assert.equal(first.rows[0].status,"in_progress");
  assert.equal(first.rows[0].question_manifest.length,2);
  assert.ok(new Date(first.rows[0].deadline_at)>new Date(first.rows[0].started_at));
  assert.equal(first.rows[0].duration_seconds_snapshot,600);
  assert.equal(first.rows[0].quiz_id_snapshot,ids.quiz);
  assert.equal(JSON.stringify(first.rows[0].question_manifest).includes("correct_option"),false);

  const secondTab=await start("ffffffff-6666-4666-8666-666666666663");
  assert.equal(secondTab.rows[0].id,ids.session1);

  await q("select * from public.asikon_course_quiz_save_draft($1,$2,'A')",[ids.session1,ids.question1]);
  const recovered=await q("select selected_option from public.asikon_course_quiz_drafts where session_id=$1 and question_id_snapshot=$2",[ids.session1,ids.question1]);
  assert.equal(recovered.rows[0].selected_option,"A","draft survives refresh");

  await assert.rejects(q("select * from public.asikon_course_quiz_submit_answer($1,$2,'Z')",[ids.session1,ids.question1]),/listed options/);
  const correct=await q("select * from public.asikon_course_quiz_submit_answer($1,$2,'A')",[ids.session1,ids.question1]);
  assert.equal(correct.rows[0].is_correct,true);
  const duplicate=await q("select * from public.asikon_course_quiz_submit_answer($1,$2,'A')",[ids.session1,ids.question1]);
  assert.equal(duplicate.rows[0].id,correct.rows[0].id);
  await assert.rejects(q("select * from public.asikon_course_quiz_submit_answer($1,$2,'B')",[ids.session1,ids.question1]),/another tab/);

  const incorrect=await q("select * from public.asikon_course_quiz_submit_answer($1,$2,'B')",[ids.session1,ids.question2]);
  assert.equal(incorrect.rows[0].is_correct,false);
  assert.equal(Number(incorrect.rows[0].points_awarded),0);
  const final=await q("select * from public.asikon_course_quiz_finalize($1)",[ids.session1]);
  assert.equal(final.rows[0].status,"completed");
  assert.equal(Number(final.rows[0].score),1);
  assert.equal(Number(final.rows[0].total_points_snapshot),2);

  const secondSession=await start(ids.session2);
  await q("select * from public.asikon_course_quiz_save_draft($1,$2,'A')",[ids.session2,ids.question1]);
  await q("select * from public.asikon_course_quiz_submit_answer($1,$2,'A')",[ids.session2,ids.question1]);
  await db.exec("reset role");
  await q("update public.asikon_course_quiz_sessions set started_at=now()-interval '2 minutes',deadline_at=now()-interval '1 minute' where id=$1",[ids.session2]);
  await q("update public.asikon_platform_courses set status='archived',archived_at=now() where id=$1",[ids.course]);
  await q("delete from public.asikon_course_quizzes where id=$1",[ids.quiz]);

  const preserved=await q(
    "select s.quiz_id,s.quiz_id_snapshot,s.status,a.question_id,a.question_id_snapshot,a.question_prompt_snapshot,a.selected_option from public.asikon_course_quiz_sessions s join public.asikon_course_quiz_answers a on a.session_id=s.id where s.id=$1 and a.question_id_snapshot=$2",
    [ids.session2,ids.question1],
  );
  assert.equal(preserved.rows[0].quiz_id,null);
  assert.equal(preserved.rows[0].quiz_id_snapshot,ids.quiz);
  assert.equal(preserved.rows[0].question_id,null);
  assert.equal(preserved.rows[0].question_id_snapshot,ids.question1);
  assert.match(preserved.rows[0].question_prompt_snapshot,/base does binary use/i);

  await asUser(db,ids.student);
  const expired=await q("select * from public.asikon_course_quiz_finalize($1)",[ids.session2]);
  assert.equal(expired.rows[0].status,"expired");
  assert.equal(Number(expired.rows[0].score),1);
  const repeatFinalize=await q("select * from public.asikon_course_quiz_finalize($1)",[ids.session2]);
  assert.equal(repeatFinalize.rows[0].status,"expired");

  await db.exec("reset role");
  await q("delete from public.asikon_course_modules where id=$1",[ids.module]);
  const afterTopicDelete=await q(
    "select s.topic_id,s.topic_title_snapshot,a.topic_id as answer_topic_id,a.topic_title_snapshot as answer_topic_title from public.asikon_course_quiz_sessions s join public.asikon_course_quiz_answers a on a.session_id=s.id where s.id=$1",
    [ids.session2],
  );
  assert.equal(afterTopicDelete.rows[0].topic_id,null);
  assert.equal(afterTopicDelete.rows[0].answer_topic_id,null);
  assert.equal(afterTopicDelete.rows[0].topic_title_snapshot,"Binary Number Systems");
  assert.equal(afterTopicDelete.rows[0].answer_topic_title,"Binary Number Systems");
  await assert.rejects(q("delete from public.asikon_platform_courses where id=$1",[ids.course]),/foreign key constraint|violates foreign key/i);
  assert.equal((await q("select count(*)::int as n from public.asikon_course_quiz_sessions where course_id=$1",[ids.course])).rows[0].n,2);
  await db.close();
});

test("confirmed spoken transcript receives rubric feedback and next-day Dhaka homework with student isolation", async () => {
  const {db,q}=await fixture();
  await asUser(db,ids.student);
  await q("insert into public.asikon_course_enrollments(user_id,course_id,status,progress_percent) values($1,$2,'active',0)",[ids.student,ids.course]);

  const submit=(request,transcript,source="web_speech_api")=>q(
    "select public.asikon_course_viva_submit($1,$2,$3,$4,$5,'en',$6,true,4::smallint) as result",
    [request,ids.course,ids.topic,ids.prompt,transcript,source],
  );
  await assert.rejects(
    q("select public.asikon_course_viva_submit($1,$2,$3,$4,$5,'en','web_speech_api',false,4::smallint)",[
      ids.viva1,ids.course,ids.topic,ids.prompt,"Binary uses base 2 and place value with zero and one.",
    ]),
    /Confirm the recognized transcript/,
  );

  const correctTranscript="Binary uses base 2. Each digit is zero or one, and place value represents powers of two.";
  const correct=(await submit(ids.viva1,correctTranscript)).rows[0].result;
  assert.equal(correct.attempt.outcome,"correct");
  assert.equal(Number(correct.attempt.score),100);
  assert.equal(correct.attempt.transcript,correctTranscript);
  assert.equal(correct.attempt.transcript_source,"web_speech_api");
  assert.equal(correct.attempt.evaluation_mode,"assisted_demo_rubric");
  assert.equal(correct.homework.status,"planned");
  const due=await q("select (now() at time zone 'Asia/Dhaka')::date + 1 as due");
  assert.equal(correct.homework.due_date,due.rows[0].due.toISOString().slice(0,10));

  const retry=(await submit(ids.viva1,correctTranscript)).rows[0].result;
  assert.equal(retry.attempt.id,correct.attempt.id);
  assert.equal(retry.homework.id,correct.homework.id);
  assert.equal((await q("select count(*)::int as n from public.asikon_course_homework")).rows[0].n,1);
  await assert.rejects(submit(ids.viva1,"A different transcript for the same request key"),/request conflict/i);

  const partial=(await submit(ids.viva2,"Binary uses zero and one.")).rows[0].result;
  assert.equal(partial.attempt.outcome,"partial");
  assert.notEqual(partial.homework.title,correct.homework.title);

  const incorrect=(await submit(ids.viva3,"It is a kind of computer language used for programming.")).rows[0].result;
  assert.equal(incorrect.attempt.outcome,"incorrect");

  const uncertain=(await submit(ids.viva4,"binary")).rows[0].result;
  assert.equal(uncertain.attempt.outcome,"uncertain");
  assert.equal(uncertain.attempt.score,null);

  const homework=await q("select title,status,due_date from public.asikon_course_homework order by created_at");
  assert.equal(homework.rows.length,4);
  assert.deepEqual(homework.rows.map(x=>x.status),["superseded","superseded","superseded","planned"]);
  assert.notEqual(homework.rows[0].title,homework.rows[3].title);
  assert.equal(new Date(homework.rows[3].due_date).toISOString().slice(0,10),due.rows[0].due.toISOString().slice(0,10));

  await q("update public.asikon_course_enrollments set progress_percent=100 where user_id=$1 and course_id=$2",[ids.student,ids.course]);
  const oralOnlyMastery=await q("select * from public.asikon_course_topic_mastery($1)",[ids.course]);
  assert.equal(oralOnlyMastery.rows.length,1,"oral evidence is recorded even before mastery threshold");
  assert.equal(oralOnlyMastery.rows[0].mastery_score,null);
  assert.equal(oralOnlyMastery.rows[0].mastery_status,"insufficient_evidence");

  const quizSession=await q("select * from public.asikon_course_quiz_start($1,$2)",[ids.session1,ids.quiz]);
  assert.equal(quizSession.rows.length,1);
  await q("select * from public.asikon_course_quiz_submit_answer($1,$2,'A')",[ids.session1,ids.question1]);
  await q("select * from public.asikon_course_quiz_submit_answer($1,$2,'A')",[ids.session1,ids.question2]);
  await q("select * from public.asikon_course_quiz_finalize($1)",[ids.session1]);
  const mastery=await q("select * from public.asikon_course_topic_mastery($1)",[ids.course]);
  assert.equal(mastery.rows.length,1);
  assert.equal(mastery.rows[0].mastery_status,"mastered");
  assert.equal(Number(mastery.rows[0].mcq_accuracy),100);
  assert.equal(Number(mastery.rows[0].viva_attempts),3);
  assert.equal(Number(mastery.rows[0].uncertain_viva),1);

  await db.exec("reset role; set role authenticated; select set_config('request.jwt.claim.sub','" + ids.second + "',false);");
  assert.equal((await q("select * from public.asikon_course_viva_attempts")).rows.length,0);
  assert.equal((await q("select * from public.asikon_course_homework")).rows.length,0);
  assert.equal((await q("select * from public.asikon_course_quiz_sessions")).rows.length,0);
  assert.equal((await q("select * from public.asikon_course_quiz_answers")).rows.length,0);
  await assert.rejects(submit("55555555-aaaa-4aaa-8aaa-555555555555",correctTranscript),/Active course enrollment required/);
  await db.close();
});
