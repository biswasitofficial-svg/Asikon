import test from "node:test";
import assert from "node:assert/strict";
import worker from "../docs/worker.mjs";

const uid="11111111-1111-4111-8111-111111111111";
const session="33333333-3333-4333-8333-333333333333";
const voice="22222222-2222-4222-8222-222222222222";
const envBase=ai=>({
 SUPABASE_URL:"https://db.test.supabase.co",
 SUPABASE_PUBLISHABLE_KEY:"sb_publishable_test",
 SUPABASE_SERVICE_ROLE_KEY:"service_role_test",
 WORKERS_AI_MODEL:"@cf/zai-org/glm-4.7-flash",
 AI_DAILY_CHAT_LIMIT:"20",
 AI_DAILY_VOICE_MINUTES:"15",
 AI:ai
});
function request(path,body,method="POST"){
 return new Request("https://asikon.test/api/"+path,{
  method,headers:{Authorization:"Bearer student-token","Content-Type":"application/json"},
  body:method==="GET"?undefined:JSON.stringify(body)
 });
}

test("AI status exposes account-scoped daily quota without exposing credentials",async t=>{
 const original=globalThis.fetch;
 t.mock.method(globalThis,"fetch",async url=>{
  const path=String(url);
  if(path.endsWith("/auth/v1/user"))return Response.json({id:uid,email_confirmed_at:"2026-01-01"});
  if(path.includes("/asikon_profiles"))return Response.json([{timezone:"Asia/Dhaka"}]);
  if(path.includes("/asikon_ai_usage"))return Response.json([{chat_count:7,voice_seconds:900}]);
  return Response.json([]);
 });
 const response=await worker.fetch(request("ai-chat",null,"GET"),envBase({run:async()=>({})}));
 const body=await response.json();
 assert.equal(response.status,200);
 assert.equal(body.configured,true);
 assert.equal(body.model,"@cf/zai-org/glm-4.7-flash");
 assert.equal(body.usage.chat_remaining,13);
 assert.equal(body.usage.voice_remaining_seconds,0);
 assert.equal(JSON.stringify(body).includes("service_role_test"),false);
});

test("daily chat quota blocks the 21st request before Workers AI runs",async t=>{
 let modelCalls=0,quotaCalls=0;
 t.mock.method(globalThis,"fetch",async(url,options={})=>{
  const path=String(url);
  if(path.endsWith("/auth/v1/user"))return Response.json({id:uid,email_confirmed_at:"2026-01-01"});
  if(path.includes("/rpc/asikon_begin_ai_request"))return Response.json({status:"new"});
  if(path.includes("/rpc/asikon_reserve_ai_usage")){quotaCalls++;return Response.json({allowed:false,chat_count:20,voice_seconds:0});}
  if(path.includes("/rpc/asikon_finish_ai_request"))return Response.json({});
  throw new Error("Unexpected Supabase request "+path);
 });
 const response=await worker.fetch(request("ai-chat",{
  request_id:"44444444-4444-4444-8444-444444444444",session_id:session,content:"Explain Newton's law"
 }),envBase({run:async()=>{modelCalls++;return {response:"Should not run"};}}));
 const body=await response.json();
 assert.equal(response.status,429);
 assert.equal(body.code,"daily_chat_limit");
 assert.equal(quotaCalls,1);
 assert.equal(modelCalls,0);
});

test("voice turns use Workers AI and do not consume the separate 20-message chat quota",async t=>{
 const urls=[];let modelName="";
 t.mock.method(globalThis,"fetch",async(url,options={})=>{
  const path=String(url);urls.push(path);
  if(path.endsWith("/auth/v1/user"))return Response.json({id:uid,email_confirmed_at:"2026-01-01"});
  if(path.includes("/asikon_voice_sessions"))return Response.json([{id:voice,status:"active",conversation_session_id:session,ends_at:new Date(Date.now()+600000).toISOString()}]);
  if(path.includes("/rpc/asikon_begin_ai_request"))return Response.json({status:"new"});
  if(path.includes("/asikon_conversation_sessions"))return Response.json([{mode:"tutor",topic_id:null}]);
  if(path.includes("/asikon_messages"))return Response.json([{role:"user",content:"4"},{role:"assistant",content:"What is 2 + 2?"}]);
  if(path.includes("/asikon_tasks"))return Response.json([]);
  if(path.includes("/rpc/asikon_finish_ai_request"))return Response.json({});
  if(path.includes("/asikon_voice_evidence"))return Response.json([]);
  throw new Error("Unexpected Supabase request "+path);
 });
 const response=await worker.fetch(request("ai-chat",{
  request_id:"55555555-5555-4555-8555-555555555555",session_id:session,
  voice_session_id:voice,voice_mode:true,language:"en",content:"4"
 }),envBase({run:async(model)=>{modelName=model;return {choices:[{message:{content:JSON.stringify({
  reply:"Correct. How would you solve 3 + 2?",
  assessment:{concept:"addition",status:"correct",feedback:"You added the numbers accurately."}
})}}]};}}));
 const body=await response.json();
 assert.equal(response.status,200);
 assert.equal(body.provider,"workers-ai");
 assert.equal(body.assessment.status,"correct");
 assert.equal(modelName,"@cf/zai-org/glm-4.7-flash");
 assert.ok(!urls.some(url=>url.includes("/rpc/asikon_reserve_ai_usage")));
 assert.ok(urls.every(url=>!url.includes("api.openai.com")&&!url.includes("generativelanguage")&&!url.includes("groq")));
});

test("Workers AI daily-neuron exhaustion returns guided-practice fallback for a voice call",async t=>{
 let finished=false;
 t.mock.method(globalThis,"fetch",async(url,options={})=>{
  const path=String(url);
  if(path.endsWith("/auth/v1/user"))return Response.json({id:uid,email_confirmed_at:"2026-01-01"});
  if(path.includes("/asikon_voice_sessions"))return Response.json([{id:voice,status:"active",conversation_session_id:session,ends_at:new Date(Date.now()+600000).toISOString()}]);
  if(path.includes("/rpc/asikon_begin_ai_request"))return Response.json({status:"new"});
  if(path.includes("/asikon_conversation_sessions"))return Response.json([{mode:"tutor",topic_id:null}]);
  if(path.includes("/asikon_messages"))return Response.json([]);
  if(path.includes("/asikon_tasks"))return Response.json([]);
  if(path.includes("/rpc/asikon_finish_ai_request")){finished=true;return Response.json({});}
  throw new Error("Unexpected Supabase request "+path);
 });
 const response=await worker.fetch(request("ai-chat",{
  request_id:"66666666-6666-4666-8666-666666666666",session_id:session,
  voice_session_id:voice,voice_mode:true,language:"bn",content:"Start my call"
 }),envBase({run:async()=>{throw new Error("Workers AI daily neuron quota exceeded");}}));
 const body=await response.json();
 assert.equal(response.status,429);
 assert.equal(body.guided_practice,true);
 assert.equal(body.code,"workers_ai_quota");
 assert.equal(finished,true);
});
