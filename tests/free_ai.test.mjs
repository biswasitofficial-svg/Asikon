import test from "node:test";
import assert from "node:assert/strict";
import {complete} from "../docs/lib/llm.mjs";
import {updateBkt,runningRate,predictConcepts,nextTopics} from "../docs/lib/concept-tracking.mjs";
import {createVoiceLoop} from "../docs/lib/voice-loop.mjs";
import worker from "../docs/worker.mjs";
import {PGlite} from "../docs/node_modules/@electric-sql/pglite/dist/index.js";

test("Wrangler enables the free Workers AI tutor model without provider API keys",async()=>{
 const {readFile}=await import("node:fs/promises");
 const config=JSON.parse(await readFile(new URL("../docs/wrangler.jsonc",import.meta.url),"utf8"));
 assert.equal(config.ai.binding,"AI");
 assert.equal(config.vars.LLM_PROVIDERS,"gemini,groq,workers-ai");
 assert.equal(config.vars.GEMINI_MODEL,"gemini-3.8-flash");
 assert.equal(config.vars.GROQ_MODEL,"openai/gpt-oss-120b");
 assert.equal(config.vars.WORKERS_AI_MODEL,"@cf/zai-org/glm-4.7-flash");
 assert.equal(config.vars.AI_DAILY_CHAT_LIMIT,"40");
 assert.equal(config.vars.AI_DAILY_VOICE_MINUTES,"15");
});
test("Worker only reports AI ready when both provider and quota credentials exist",async()=>{
 const original=globalThis.fetch;
 globalThis.fetch=async url=>String(url).includes("/auth/v1/user")
  ? new Response(JSON.stringify({id:"00000000-0000-4000-8000-000000000001",email_confirmed_at:"2026-01-01"}),{status:200})
  : new Response("{}",{status:200});
 const request=()=>new Request("https://asikon.test/api/ai-chat",{headers:{Authorization:"Bearer test"}});
 const base={SUPABASE_URL:"https://supabase.test",SUPABASE_PUBLISHABLE_KEY:"public",AI:{run:async()=>({response:"ok"})},WORKERS_AI_MODEL:"@cf/zai-org/glm-4.7-flash",LLM_PROVIDERS:"workers-ai"};
 try{
  const notReady=await worker.fetch(request(),base);const a=await notReady.json();
  assert.equal(a.provider_configured,true);assert.equal(a.quota_configured,false);assert.equal(a.configured,false);
  const ready=await worker.fetch(request(),{...base,SUPABASE_SERVICE_ROLE_KEY:"service"});const b=await ready.json();
  assert.equal(b.provider_configured,true);assert.equal(b.quota_configured,true);assert.equal(b.configured,true);
 }finally{globalThis.fetch=original;}
});
test("provider fallback moves from Gemini 429 to Groq once",async()=>{
 const original=globalThis.fetch;let gemini=0,groq=0;
 globalThis.fetch=async(url)=>{if(String(url).includes("generativelanguage")){gemini++;return new Response("{}",{status:429});}groq++;return new Response(JSON.stringify({choices:[{message:{content:"Hello"}}]}),{status:200,headers:{"Content-Type":"application/json"}});};
 try{const result=await complete({system:"tutor",messages:[{role:"user",content:"Hi"}],maxTokens:400,env:{LLM_PROVIDERS:"gemini,groq",GEMINI_API_KEY:"test",GEMINI_MODEL:"test-gemini",GROQ_API_KEY:"test",GROQ_MODEL:"test-groq"}});assert.equal(result.provider,"groq");assert.equal(result.model,"test-groq");assert.equal(result.text,"Hello");assert.equal(gemini,1);assert.equal(groq,1);}finally{globalThis.fetch=original;}
});

test("quota denial blocks chat before any LLM provider is called",async()=>{
 const original=globalThis.fetch;let providerCalls=0;
 globalThis.fetch=async(url)=>{if(String(url).includes("/auth/v1/user"))return new Response(JSON.stringify({id:"00000000-0000-4000-8000-000000000001",email_confirmed_at:"2026-01-01"}),{status:200});if(String(url).includes("asikon_begin_ai_request"))return new Response(JSON.stringify({status:"new"}),{status:200});if(String(url).includes("asikon_reserve_ai_usage"))return new Response(JSON.stringify({allowed:false,chat_count:40}),{status:200});if(String(url).includes("asikon_finish_ai_request"))return new Response("{}",{status:200});providerCalls++;return new Response("{}",{status:500});};
 try{const response=await worker.fetch(new Request("https://asikon.test/api/ai-chat",{method:"POST",headers:{Authorization:"Bearer test","Content-Type":"application/json"},body:JSON.stringify({request_id:"00000000-0000-4000-8000-000000000002",session_id:"00000000-0000-4000-8000-000000000003",content:"Help"})}),{SUPABASE_URL:"https://supabase.test",SUPABASE_PUBLISHABLE_KEY:"public",SUPABASE_SERVICE_ROLE_KEY:"service",AI_DAILY_CHAT_LIMIT:"40"});assert.equal(response.status,429);assert.equal(providerCalls,0);}finally{globalThis.fetch=original;}
});

test("fixed BKT and Laplace running-rate update without fitting",()=>{
 const next=updateBkt(.3,true);assert.ok(next>.3&&next<1);assert.equal(runningRate(0,0),.5);assert.equal(runningRate(1,2),.5);
 const p=predictConcepts([{concept_id:"a",correct:true},{concept_id:"b",correct:false}],["a","b"]);
 assert.ok(p.a.bkt>p.b.bkt);assert.deepEqual(nextTopics(p,1),["b"]);
});

test("voice loop pauses listening during speech and ends cleanly",async()=>{
 let current,started=0,spoken=0,sent=0;
 const loop=createVoiceLoop({recognitionFactory:()=>{current={start(){started++;},stop(){},abort(){}};return current;},send:async text=>{sent++;return "Reply";},speak:async()=>{spoken++;},onState:()=>{}});
 loop.start();assert.equal(started,1);
 const event={results:[{0:{transcript:"Explain photosynthesis"},isFinal:true}],length:1};
 await current.onresult(event);
 assert.equal(sent,1);assert.equal(spoken,1);assert.equal(started,2);
 loop.end();assert.equal(loop.state.running,false);
});

test("research withdrawal SQL deletes reviews before participant logs",async()=>{
 const {readFile}=await import("node:fs/promises");
 const sql=await readFile(new URL("../supabase/migrations/20261212000100_asikon_ai_research.sql",import.meta.url),"utf8");
 const fn=sql.slice(sql.indexOf("create or replace function public.asikon_withdraw_research()"));
 assert.ok(fn.indexOf("delete from public.asikon_teacher_reviews")<fn.indexOf("delete from public.asikon_research_logs"));
 assert.match(fn,/consented=false,withdrawn_at=now\(\)/);
 assert.doesNotMatch(sql,/create policy "Teachers (?:insert|read) own reviews"/);
 assert.match(sql,/grant all on public\.asikon_research_consent to service_role/);
 assert.match(sql,/revoke all on function public\.asikon_reserve_ai_usage\(uuid,text,integer,integer,integer\) from public, anon, authenticated/);
 assert.match(sql,/revoke all on function public\.asikon_fill_teacher_review_ai_provenance\(\) from public, anon, authenticated/);
});

test("Supabase migration enforces quotas and withdrawal deletes linked research rows",async()=>{
 const db=new PGlite();
 try{
  await db.exec("create schema auth; create role anon; create role authenticated; create role service_role; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;");
  const {readFile}=await import("node:fs/promises");
  const sql=await readFile(new URL("../supabase/migrations/20261212000100_asikon_ai_research.sql",import.meta.url),"utf8");
  await db.exec(sql);
  const student="00000000-0000-4000-8000-000000000011",teacher="00000000-0000-4000-8000-000000000012";
  await db.exec("insert into auth.users(id) values('"+student+"'),('"+teacher+"');");
  const usage=await db.query("select public.asikon_reserve_ai_usage($1,'chat',2,900,0) as result",[student]);
  assert.equal(usage.rows[0].result.allowed,true);
  await db.query("select public.asikon_reserve_ai_usage($1,'chat',2,900,0)",[student]);
  const denied=await db.query("select public.asikon_reserve_ai_usage($1,'chat',2,900,0) as result",[student]);
  assert.equal(denied.rows[0].result.allowed,false);
  const consent=await db.query("insert into public.asikon_research_consent(user_id,consented) values($1,true) returning study_id",[student]);
  const studyId=consent.rows[0].study_id;
  await db.query("insert into public.asikon_research_logs(user_id,study_id,provider,model,prompt_version,reply_id) values($1,$2,'gemini','model-x','v1','00000000-0000-4000-8000-000000000013')",[student,studyId]);
  await db.query("insert into public.asikon_teacher_reviews(reply_id,teacher_id) values('00000000-0000-4000-8000-000000000013',$1)",[teacher]);
  const linked=await db.query("select provider,model,prompt_version,student_study_id from public.asikon_teacher_reviews where reply_id='00000000-0000-4000-8000-000000000013'");
  assert.equal(linked.rows[0].provider,"gemini");assert.equal(linked.rows[0].model,"model-x");assert.equal(linked.rows[0].prompt_version,"v1");assert.equal(linked.rows[0].student_study_id,studyId);
  await db.exec("select set_config('request.jwt.claim.sub','"+student+"',false); select public.asikon_withdraw_research();");
  const [logs,reviews,flags]=await Promise.all([
   db.query("select count(*)::int as n from public.asikon_research_logs where user_id=$1",[student]),
   db.query("select count(*)::int as n from public.asikon_teacher_reviews where student_study_id=$1",[studyId]),
   db.query("select consented from public.asikon_research_consent where user_id=$1",[student])
  ]);
  assert.equal(logs.rows[0].n,0);assert.equal(reviews.rows[0].n,0);assert.equal(flags.rows[0].consented,false);
 } finally {await db.close();}
});

test("Worker grounds tutor prompt in the signed-in student's selected course, topic and learning records",async t=>{
 const original=globalThis.fetch;let tutorContext="",finishBody=null;
 const uid="00000000-0000-4000-8000-000000000001",session="00000000-0000-4000-8000-000000000002",topic="00000000-0000-4000-8000-000000000003";
 t.mock.method(globalThis,"fetch",async(url,init={})=>{
  const path=String(url);
  if(path.includes("/auth/v1/user"))return Response.json({id:uid,email_confirmed_at:"2026-01-01"});
  if(path.includes("asikon_begin_ai_request"))return Response.json({status:"new"});
  if(path.includes("asikon_reserve_ai_usage"))return Response.json({allowed:true});
  if(path.includes("asikon_conversation_sessions"))return Response.json([{mode:"tutor",topic_id:topic}]);
  if(path.includes("asikon_messages"))return Response.json([{role:"user",content:"Explain Newton's second law"}]);
  if(path.includes("asikon_tasks"))return Response.json([]);
  if(path.includes("asikon_concept_predictions"))return Response.json([]);
  if(path.includes("asikon_topics"))return Response.json([{id:topic,title:"Newton's Laws",course_id:"00000000-0000-4000-8000-000000000004",practice_key:null}]);
  if(path.includes("asikon_courses"))return Response.json([{id:"00000000-0000-4000-8000-000000000004",title:"Physics",priority:2}]);
  if(path.includes("asikon_notes"))return Response.json([{content:"My teacher said acceleration changes with net force."}]);
  if(path.includes("asikon_attempts"))return Response.json([{question_id:"q-force",correct:false,created_at:"2026-12-11T10:00:00Z"}]);
  if(path.includes("asikon_checkins"))return Response.json([{local_date:"2026-12-11",summary:"I need help understanding force and acceleration."}]);
  if(path.includes("asikon_finish_ai_request")){finishBody=JSON.parse(init.body);return Response.json({});}
  throw new Error("Unexpected Supabase request: "+path);
 });
 const env={SUPABASE_URL:"https://supabase.test",SUPABASE_PUBLISHABLE_KEY:"public",SUPABASE_SERVICE_ROLE_KEY:"service",LLM_PROVIDERS:"workers-ai",WORKERS_AI_MODEL:"@cf/test-model",AI:{run:async(model,input)=>{tutorContext=input.messages[0].content;return {response:"Newton's second law relates net force, mass and acceleration."};}}};
 try{
  const response=await worker.fetch(new Request("https://asikon.test/api/ai-chat",{method:"POST",headers:{Authorization:"Bearer test","Content-Type":"application/json"},body:JSON.stringify({request_id:"00000000-0000-4000-8000-000000000005",session_id:session,content:"Explain Newton's second law"})}),env);
  const body=await response.json();
  assert.equal(response.status,200);assert.equal(body.provider,"workers-ai");assert.match(body.reply,/Newton's second law/);
  assert.match(tutorContext,/Physics/);assert.match(tutorContext,/Newton's Laws/);assert.match(tutorContext,/acceleration changes with net force/);assert.match(tutorContext,/I need help understanding force and acceleration/);
  assert.equal(finishBody.p_success,true);
 }finally{globalThis.fetch=original;}
});
test("Worker returns a retryable failure, not a successful AI reply, when all providers return empty output",async t=>{
 const original=globalThis.fetch;let finishBody=null;
 t.mock.method(globalThis,"fetch",async(url,init={})=>{
  const path=String(url);
  if(path.includes("/auth/v1/user"))return Response.json({id:"00000000-0000-4000-8000-000000000001",email_confirmed_at:"2026-01-01"});
  if(path.includes("asikon_begin_ai_request"))return Response.json({status:"new"});
  if(path.includes("asikon_reserve_ai_usage"))return Response.json({allowed:true});
  if(path.includes("asikon_conversation_sessions"))return Response.json([{mode:"tutor",topic_id:null}]);
  if(path.includes("asikon_messages"))return Response.json([{role:"user",content:"Please help"}]);
  if(path.includes("asikon_tasks")||path.includes("asikon_concept_predictions"))return Response.json([]);
  if(path.includes("asikon_finish_ai_request")){finishBody=JSON.parse(init.body);return Response.json({});}
  throw new Error("Unexpected Supabase request: "+path);
 });
 const env={SUPABASE_URL:"https://supabase.test",SUPABASE_PUBLISHABLE_KEY:"public",SUPABASE_SERVICE_ROLE_KEY:"service",LLM_PROVIDERS:"workers-ai",WORKERS_AI_MODEL:"@cf/test-model",AI:{run:async()=>({})}};
 try{
  const response=await worker.fetch(new Request("https://asikon.test/api/ai-chat",{method:"POST",headers:{Authorization:"Bearer test","Content-Type":"application/json"},body:JSON.stringify({request_id:"00000000-0000-4000-8000-000000000006",session_id:"00000000-0000-4000-8000-000000000002",content:"Please help"})}),env);
  assert.equal(response.status,503);assert.match((await response.json()).error,/temporarily unavailable/i);assert.equal(finishBody.p_success,false);
 }finally{globalThis.fetch=original;}
});
