import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "../docs/node_modules/@electric-sql/pglite/dist/index.js";

const migration=path=>readFile(new URL("../supabase/migrations/"+path,import.meta.url),"utf8");
test("AI quota, consent withdrawal, fixed BKT, running-rate predictions and blinded teacher provenance",async()=>{
 const db=new PGlite();
 await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
  create schema auth; create table auth.users(id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
  grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;
  insert into auth.users values
   ('11111111-1111-4111-8111-111111111111'),
   ('22222222-2222-4222-8222-222222222222');`);
 await db.exec(await migration("202612070001_phase1.sql"));
 await db.exec(await migration("202612070002_asikon_access_refinements.sql"));
 await db.exec(await migration("20261208111507_asikon_home_voice_teacher.sql"));
 await db.exec(await migration("202612120001_asikon_free_ai_research.sql"));
 const student="11111111-1111-4111-8111-111111111111";
 const teacher="22222222-2222-4222-8222-222222222222";
 const query=(sql,args=[])=>db.query(sql,args);
 const asUser=async id=>db.exec(`reset role;set role authenticated;select set_config('request.jwt.claim.sub','${id}',false);`);
 const asService=async()=>db.exec("reset role;set role service_role;");
 await asUser(student);
 await query(`select public.asikon_onboard_student('Student One','Math','Fractions','fractions','Asia/Dhaka',30,'19:00',false)`);
 const topic=(await query("select id from public.asikon_topics where user_id=$1",[student])).rows[0].id;
 await query(`select public.asikon_save_checkin(gen_random_uuid(),$1,'["Math"]'::jsonb,'','',false)`,[topic]);
 assert.equal((await query("select concept_key from public.asikon_checkins where user_id=$1",[student])).rows[0].concept_key,"fractions");

 await query("select public.asikon_submit_practice($1,$2,'fractions-1','5/6')",["33333333-3333-4333-8333-333333333333",topic]);
 let progress=(await query("select * from public.asikon_concept_progress where user_id=$1",[student])).rows[0];
 assert.ok(Math.abs(progress.bkt_mastery-0.6926829268292682)<1e-10);
 assert.ok(Math.abs(progress.running_rate-(2/3))<1e-10);
 assert.equal(progress.attempt_count,1);
 assert.equal((await query("select count(*)::int n from public.asikon_concept_predictions")).rows[0].n,0,"no research prediction is stored before explicit study consent");

 await asService();
 const study=(await query("select public.asikon_set_study_consent($1,'asikon-study-v1') as id",[student])).rows[0].id;
 assert.ok(study);
 await query("select public.asikon_consume_ai_quota($1,'chat',2)",[student]);
 await query("select public.asikon_consume_ai_quota($1,'chat',2)",[student]);
 await assert.rejects(query("select public.asikon_consume_ai_quota($1,'chat',2)",[student]),/AI_CHAT_DAILY_LIMIT/);
 assert.equal((await query("select chat_count from public.asikon_ai_usage where user_id=$1",[student])).rows[0].chat_count,2);
 const localDay=(await query("select (now() at time zone 'Asia/Dhaka')::date as d")).rows[0].d;
 await query("insert into public.asikon_ai_usage(user_id,day,voice_seconds) values($1,$2,900) on conflict(user_id,day) do update set voice_seconds=900",[student,localDay]);
 await assert.rejects(query("select public.asikon_start_browser_voice($1,900)",[student]),/AI_VOICE_DAILY_LIMIT/);
 await asUser(student);
 await assert.rejects(query("select public.asikon_set_study_consent($1,'asikon-study-v1')",[student]),/permission denied/);

 await asUser(student);
 await query("select public.asikon_submit_practice($1,$2,'fractions-1','1/2')",["44444444-4444-4444-8444-444444444444",topic]);
 const prediction=(await query("select * from public.asikon_concept_predictions where study_id=$1",[study])).rows[0];
 assert.equal(prediction.target_correct,false);
 assert.ok(Math.abs(prediction.running_probability-(2/3))<1e-10);
 assert.ok(Math.abs(prediction.bkt_probability-(progress.bkt_mastery*0.9+(1-progress.bkt_mastery)*0.2))<1e-10);
 assert.equal(prediction.predicted_at instanceof Date || typeof prediction.predicted_at==="string",true);

 const session=(await query("insert into public.asikon_conversation_sessions(user_id,mode) values($1,'tutor') returning id",[student])).rows[0].id;
 const request="55555555-5555-4555-8555-555555555555";
 await query("select public.asikon_begin_ai_request($1,$2,'Explain fractions')",[request,session]);
 await asService();
 await query("select public.asikon_finish_ai_request($1,$2,'Try a hint first.',true,'gemini','test-gemini','asikon-tutor-v1')",[student,request]);
 const reply=(await query("select * from public.asikon_ai_replies where user_id=$1 order by created_at desc limit 1",[student])).rows[0];
 assert.equal(reply.provider,"gemini");
 assert.equal((await query("select count(*)::int n from public.asikon_research_events where study_id=$1 and event_type='ai_reply'",[study])).rows[0].n,1);
 await query("select public.asikon_log_early_support_signal($1,0.61,'oulad-day28-logistic-v1',true)",[student]);
 assert.equal((await query("select count(*)::int n from public.asikon_research_events where study_id=$1 and event_type='early_support_signal'",[study])).rows[0].n,1);

 await query("insert into public.asikon_teachers(user_id,display_name,verified) values($1,'Teacher One',true)",[teacher]);
 await asUser(student);
 const link=(await query("insert into public.asikon_teacher_links(user_id,teacher_id) values($1,$2) returning id",[student,teacher])).rows[0].id;
 const report=(await query("insert into public.asikon_shared_reports(user_id,link_id,content,ai_reply_id) values($1,$2,'Please review this explanation of fractions.',(select id from public.asikon_ai_replies where user_id=$1 order by created_at desc limit 1)) returning id",[student,link])).rows[0].id;
 await asService();
 const pair=(await query("select public.asikon_create_blind_review_pair($1,$2,'Reply from A','gemini','gemini-free','Reply from B','groq','groq-free','asikon-tutor-v1') as pair",[report,teacher])).rows[0].pair;
 const pairId=pair.id;
 await asUser(teacher);
 await query("insert into public.asikon_teacher_reviews(user_id,report_id,teacher_id,blind_pair_id,blind_candidate,identification,relevance,accuracy,personalization,safety,feedback) values($1,$2,$3,$4,'A',2,2,2,2,2,'Clear and supportive.')",[student,report,teacher,pairId]);
 const publicReview=(await query("select * from public.asikon_teacher_reviews_public where blind_pair_id=$1",[pairId])).rows[0];
 assert.equal(publicReview.blind_candidate,"A");
 assert.equal("provider" in publicReview,false);
 assert.equal("model" in publicReview,false);
 await assert.rejects(query("select provider from public.asikon_teacher_reviews where blind_pair_id=$1",[pairId]),/permission denied/);
 await asService();
 const privateReview=(await query("select provider,model,prompt_version,reviewer_study_id from public.asikon_teacher_reviews where blind_pair_id=$1",[pairId])).rows[0];
 assert.equal(privateReview.provider,"gemini");
 assert.equal(privateReview.model,"gemini-free");
 assert.ok(privateReview.reviewer_study_id);
 const exported=(await query("select * from public.asikon_research_export where study_id=$1",[study])).rows;
 assert.ok(exported.length>=4);
 for(const row of exported){
  assert.equal("user_id" in row,false);
  assert.equal("attempt_id" in row,false);
  assert.equal("reply_id" in row,false);
  assert.equal("teacher_id" in row,false);
 }

 await asUser(student);
 await query("select public.asikon_withdraw_study_consent()");
 await asService();
 assert.equal((await query("select study_id,study_consent_at from public.asikon_profiles where id=$1",[student])).rows[0].study_id,null);
 assert.equal((await query("select count(*)::int n from public.asikon_research_events where study_id=$1",[study])).rows[0].n,0);
 assert.equal((await query("select count(*)::int n from public.asikon_concept_predictions where study_id=$1",[study])).rows[0].n,0);
 assert.equal((await query("select count(*)::int n from public.asikon_teacher_reviews where study_id=$1",[study])).rows[0].n,0);
 assert.equal((await query("select count(*)::int n from public.asikon_blind_review_pairs where study_id=$1",[study])).rows[0].n,0);
 assert.equal((await query("select count(*)::int n from asikon_private.asikon_blind_review_provenance where pair_id=$1",[pairId])).rows[0].n,0);
 assert.equal((await query("select count(*)::int n from asikon_private.asikon_research_reviewers where study_id=$1",[study])).rows[0].n,0);
 assert.equal((await query("select count(*)::int n from public.asikon_concept_progress where user_id=$1",[student])).rows[0].n,1,"operational personal concept progress remains after study withdrawal");
 assert.equal((await query("select count(*)::int n from public.asikon_ai_replies where user_id=$1",[student])).rows[0].n,3,"ordinary AI conversation replies remain in the student's app history");
 await db.close();
});
