import test from "node:test";
import assert from "node:assert/strict";
import {readFile,readdir} from "node:fs/promises";
import {PGlite} from "../docs/node_modules/@electric-sql/pglite/dist/index.js";

test("free AI quotas, voice-call idempotency, answer evidence and next-day task are account-scoped", {timeout:60000}, async()=>{
 const db=new PGlite();
 try {
  await db.exec("create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;");
  for(const file of (await readdir(new URL("../supabase/migrations/",import.meta.url))).sort()) {
   try { await db.exec(await readFile(new URL("../supabase/migrations/"+file,import.meta.url),"utf8")); }
   catch(error) { throw new Error("Migration "+file+": "+error.message); }
  }
  const student="11111111-1111-4111-8111-111111111111";
  const other="22222222-2222-4222-8222-222222222222";
  const asUser=async id=>db.exec("reset role;set role authenticated;select set_config('request.jwt.claim.sub','"+id+"',false);");
  await db.query("insert into auth.users(id) values($1),($2)",[student,other]);
  await asUser(student);
  await db.query("select public.asikon_onboard_student('Student','Math','Fractions','fractions','Asia/Dhaka',30,'19:00',false)");
  const topic=(await db.query("select id from public.asikon_topics limit 1")).rows[0].id;
  const conversation=(await db.query("insert into public.asikon_conversation_sessions(user_id,mode,topic_id) values($1,'tutor',$2) returning id",[student,topic])).rows[0].id;

  await db.exec("grant all on all tables in schema public to service_role;grant all on all sequences in schema public to service_role;reset role;set role service_role;");
  for(let index=0;index<20;index++){
   const result=(await db.query("select public.asikon_reserve_ai_usage($1,'chat',20,900,0) as value",[student])).rows[0].value;
   assert.equal(result.allowed,true);
  }
  const denied=(await db.query("select public.asikon_reserve_ai_usage($1,'chat',20,900,0) as value",[student])).rows[0].value;
  assert.equal(denied.allowed,false);
  assert.equal(denied.chat_count,20);
  await db.query("select public.asikon_release_ai_usage($1,'chat',1)",[student]);
  const afterRelease=(await db.query("select public.asikon_reserve_ai_usage($1,'chat',20,900,0) as value",[student])).rows[0].value;
  assert.equal(afterRelease.allowed,true);
  assert.equal(afterRelease.chat_count,20);

  const request="33333333-3333-4333-8333-333333333333";
  const reserved=(await db.query("select public.asikon_reserve_voice($1,$2,$3) as value",[student,request,topic])).rows[0].value;
  assert.equal(reserved.created,true);
  const voiceSession=reserved.session.id;
  const retry=(await db.query("select public.asikon_reserve_voice($1,$2,$3) as value",[student,request,topic])).rows[0].value;
  assert.equal(retry.created,false);
  assert.equal(retry.session.id,voiceSession);
  const voiceQuota=(await db.query("select public.asikon_reserve_ai_usage($1,'voice',20,900,900) as value",[student])).rows[0].value;
  assert.equal(voiceQuota.allowed,true);
  assert.equal(voiceQuota.voice_seconds,900);
  const consent=(await db.query("select public.asikon_save_ai_consent($1,'2026-12-13-v1') as value",[student])).rows[0].value;
  assert.equal(consent.consented,true);
  await db.query("select public.asikon_record_call_event($1,'declined',1,now())",[student]);
  await assert.rejects(
   db.query("select public.asikon_reserve_voice($1,$2,$3)",[student,"44444444-4444-4444-8444-444444444444",topic]),
   /already active|Daily voice session limit/
  );

  await db.query("insert into public.asikon_voice_evidence(request_id,user_id,voice_session_id,topic_id,concept,assessment,feedback,attempt,local_date) values($1,$2,$3,$4,'fractions','correct','Correct definition.',1,(now() at time zone 'Asia/Dhaka')::date)",[
   "55555555-5555-4555-8555-555555555555",student,voiceSession,topic
  ]);
  const evidence=(await db.query("select attempt,local_date from public.asikon_voice_evidence where request_id=$1",["55555555-5555-4555-8555-555555555555"])).rows[0];
  assert.equal(evidence.attempt,1);
  assert.equal((await db.query("select count(*)::int as n from information_schema.columns where table_schema='public' and table_name='asikon_voice_evidence' and column_name in ('question','answer')")).rows[0].n,0);
  await db.query("update public.asikon_voice_sessions set created_at=now()-interval '11 minutes' where id=$1",[voiceSession]);
  await db.query("select public.asikon_complete_voice_session($1,$2,$3,$4,$5)",[
   student,voiceSession,"Understood fractions; needs more practice with equivalent values.","Solve three equivalent-fraction examples.",topic
  ]);
  const saved=(await db.query("select status,duration_seconds,summary_approved_at from public.asikon_voice_sessions where id=$1",[voiceSession])).rows[0];
  assert.equal(saved.status,"completed");
  assert.ok(saved.duration_seconds>=600);
  assert.ok(saved.summary_approved_at);
  const task=(await db.query("select title,due_date,source_key from public.asikon_tasks where source_key=$1",["voice-call:"+voiceSession])).rows[0];
  assert.equal(task.title,"Solve three equivalent-fraction examples.");
  assert.equal(task.source_key,"voice-call:"+voiceSession);
  assert.equal((await db.query("select count(*)::int as n from public.asikon_activity_events where source_key=$1",["voice-call:"+voiceSession])).rows[0].n,1);

  await asUser(student);
  assert.equal((await db.query("select count(*)::int as n from public.asikon_voice_evidence")).rows[0].n,1);
  assert.equal((await db.query("select count(*)::int as n from public.asikon_ai_usage")).rows[0].n,1);
  assert.equal((await db.query("select count(*)::int as n from public.asikon_ai_consents")).rows[0].n,1);
  assert.equal((await db.query("select count(*)::int as n from public.asikon_call_events")).rows[0].n,1);
  await asUser(other);
  assert.equal((await db.query("select count(*)::int as n from public.asikon_voice_evidence")).rows[0].n,0);
  assert.equal((await db.query("select count(*)::int as n from public.asikon_ai_usage")).rows[0].n,0);
  assert.equal((await db.query("select count(*)::int as n from public.asikon_ai_consents")).rows[0].n,0);
  assert.equal((await db.query("select count(*)::int as n from public.asikon_call_events")).rows[0].n,0);
  await db.exec("reset role;set role service_role;");
  await assert.rejects(
   db.query("select public.asikon_reserve_voice($1,$2,$3)",[student,"66666666-6666-4666-8666-666666666666",topic]),
   /Daily voice session limit/
  );
  await asUser(student);
  await db.query("select public.asikon_delete_learning_data()");
  assert.equal((await db.query("select count(*)::int as n from public.asikon_ai_usage")).rows[0].n,0);
  assert.equal((await db.query("select count(*)::int as n from public.asikon_ai_consents")).rows[0].n,0);
  assert.equal((await db.query("select count(*)::int as n from public.asikon_call_events")).rows[0].n,0);
  assert.equal((await db.query("select count(*)::int as n from public.asikon_voice_evidence")).rows[0].n,0);
  await db.exec("reset role");
  assert.equal((await db.query("select count(*)::int as n from auth.users")).rows[0].n,2);
 } finally { await db.close(); }
});
