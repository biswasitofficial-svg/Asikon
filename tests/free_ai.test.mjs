import test from "node:test";
import assert from "node:assert/strict";
import worker from "../docs/worker.mjs";

const uid="11111111-1111-4111-8111-111111111111";
const session="33333333-3333-4333-8333-333333333333";
const voice="22222222-2222-4222-8222-222222222222";
const consentVersion="2026-12-13-v1";
const envBase=()=>({
 SUPABASE_URL:"https://db.test.supabase.co",
 SUPABASE_PUBLISHABLE_KEY:"sb_publishable_test",
 SUPABASE_SERVICE_ROLE_KEY:"service_role_test",
 GEMINI_API_KEY:"gemini-test-secret",
 GROQ_API_KEY:"groq-test-secret",
 GEMINI_MODEL:"gemini-3.8-flash",
 GROQ_MODEL:"openai/gpt-oss-20b",
 AI_DAILY_CHAT_LIMIT:"20",
 AI_DAILY_VOICE_MINUTES:"15"
});
function request(path,body,method="POST"){
 return new Request("https://asikon.test/api/"+path,{
  method,headers:{Authorization:"Bearer student-token","Content-Type":"application/json"},
  body:method==="GET"?undefined:JSON.stringify(body)
 });
}
function tutorJson(){
 return JSON.stringify({
  reply:"Correct. How would you solve 3 + 2?",
  assessment:{concept:"addition",status:"correct",feedback:"You added the numbers accurately."}
 });
}
function commonSupabase(url,options={}) {
 const path=String(url);
 if(path.endsWith("/auth/v1/user"))return Response.json({id:uid,email_confirmed_at:"2026-01-01"});
 if(path.includes("/asikon_profiles"))return Response.json([{timezone:"Asia/Dhaka"}]);
 if(path.includes("/asikon_ai_usage"))return Response.json([{chat_count:7,voice_seconds:900}]);
 if(path.includes("/asikon_ai_consents"))return Response.json([{consent_version:consentVersion}]);
 if(path.includes("/asikon_voice_sessions"))return Response.json([{id:voice,status:"active",topic_id:null,ends_at:new Date(Date.now()+600000).toISOString(),created_at:new Date(Date.now()-60000).toISOString()}]);
 if(path.includes("/rpc/asikon_begin_ai_request"))return Response.json({status:"new"});
 if(path.includes("/asikon_conversation_sessions"))return Response.json([{mode:"tutor",topic_id:null}]);
 if(path.includes("/asikon_messages"))return Response.json([{role:"user",content:"4"},{role:"assistant",content:"What is 2 + 2?"}]);
 if(path.includes("/asikon_tasks"))return Response.json([]);
 if(path.includes("/rpc/asikon_finish_ai_request"))return Response.json({});
 if(path.includes("/asikon_voice_evidence"))return Response.json([]);
 if(options.method==="PATCH" || options.method==="POST")return Response.json({});
 return Response.json([]);
}

test("AI status reports configured providers and account-scoped daily quotas without exposing secrets",async t=>{
 t.mock.method(globalThis,"fetch",async(url,options={})=>commonSupabase(url,options));
 const response=await worker.fetch(request("ai-chat",null,"GET"),envBase());
 const body=await response.json();
 assert.equal(response.status,200);
 assert.equal(body.configured,true);
 assert.equal(body.ai_available,true);
 assert.deepEqual(body.providers,["gemini","groq"]);
 assert.equal(body.provider_consent,true);
 assert.equal(body.usage.chat_remaining,13);
 assert.equal(body.usage.voice_remaining_seconds,0);
 assert.equal(JSON.stringify(body).includes("service_role_test"),false);
 assert.equal(JSON.stringify(body).includes("gemini-test-secret"),false);
 assert.equal(JSON.stringify(body).includes("groq-test-secret"),false);
});

test("daily chat quota blocks the 21st request before calling an AI provider",async t=>{
 let modelCalls=0,quotaCalls=0;
 t.mock.method(globalThis,"fetch",async(url,options={})=>{
  const path=String(url);
  if(path.endsWith("/auth/v1/user"))return Response.json({id:uid,email_confirmed_at:"2026-01-01"});
  if(path.includes("/asikon_ai_consents"))return Response.json([{consent_version:consentVersion}]);
  if(path.includes("/rpc/asikon_begin_ai_request"))return Response.json({status:"new"});
  if(path.includes("/rpc/asikon_reserve_ai_usage")){quotaCalls++;return Response.json({allowed:false,chat_count:20,voice_seconds:0});}
  if(path.includes("/rpc/asikon_cancel_ai_request"))return Response.json({});
  if(path.includes("generativelanguage.googleapis.com")||path.includes("api.groq.com")){modelCalls++;return Response.json({});}
  throw new Error("Unexpected request "+path);
 });
 const response=await worker.fetch(request("ai-chat",{
  request_id:"44444444-4444-4444-8444-444444444444",session_id:session,content:"Explain Newton's law"
 }),envBase());
 const body=await response.json();
 assert.equal(response.status,429);
 assert.equal(body.code,"daily_chat_limit");
 assert.equal(quotaCalls,1);
 assert.equal(modelCalls,0);
});

test("voice turns use Gemini first, persist checked evidence, and do not consume chat quota",async t=>{
 const urls=[];let providerBody,providerHeaders;
 t.mock.method(globalThis,"fetch",async(url,options={})=>{
  const path=String(url);urls.push(path);
  if(path.includes("generativelanguage.googleapis.com")){
   providerBody=JSON.parse(options.body);providerHeaders=options.headers;
   return Response.json({candidates:[{content:{parts:[{text:tutorJson()}]}}]});
  }
  return commonSupabase(url,options);
 });
 const response=await worker.fetch(request("voice-turn",{
  request_id:"55555555-5555-4555-8555-555555555555",
  voice_session_id:voice,language:"en",history:[{role:"assistant",content:"What is 2 + 2?"}],content:"4"
 }),envBase());
 const body=await response.json();
 assert.equal(response.status,200);
 assert.equal(body.provider,"gemini");
 assert.equal(body.model,"gemini-3.8-flash");
 assert.equal(body.assessment.status,"correct");
 assert.equal(providerHeaders["x-goog-api-key"],"gemini-test-secret");
 assert.equal(providerBody.generationConfig.responseMimeType,"application/json");
 assert.ok(urls.some(url=>url.includes("/rpc/asikon_record_voice_evidence")));
 assert.ok(!urls.some(url=>url.includes("/asikon_messages")));
 assert.ok(!urls.some(url=>url.includes("/rpc/asikon_reserve_ai_usage")));
 assert.ok(!urls.some(url=>url.includes("api.groq.com")));
});

test("Groq is used automatically when Gemini free quota is exhausted",async t=>{
 const urls=[];
 t.mock.method(globalThis,"fetch",async(url,options={})=>{
  const path=String(url);urls.push(path);
  if(path.includes("generativelanguage.googleapis.com"))return new Response(JSON.stringify({error:{message:"Quota exceeded"}}),{status:429,headers:{"Content-Type":"application/json"}});
  if(path.includes("api.groq.com")){
   const body=JSON.parse(options.body);
   assert.equal(body.model,"openai/gpt-oss-20b");
   assert.equal(body.response_format.type,"json_object");
   return Response.json({choices:[{message:{content:tutorJson()}}]});
  }
  return commonSupabase(url,options);
 });
 const response=await worker.fetch(request("voice-turn",{
  request_id:"66666666-6666-4666-8666-666666666666",
  voice_session_id:voice,language:"en",history:[{role:"assistant",content:"What is 2 + 2?"}],content:"4"
 }),envBase());
 const body=await response.json();
 assert.equal(response.status,200);
 assert.equal(body.provider,"groq");
 assert.equal(body.assessment.status,"correct");
 assert.ok(urls.some(url=>url.includes("generativelanguage.googleapis.com")));
 assert.ok(urls.some(url=>url.includes("api.groq.com/openai/v1/chat/completions")));
});

test("AI messages are blocked until the student accepts the provider disclosure",async t=>{
 let modelCalls=0,reservations=0;
 t.mock.method(globalThis,"fetch",async(url,options={})=>{
  const path=String(url);
  if(path.endsWith("/auth/v1/user"))return Response.json({id:uid,email_confirmed_at:"2026-01-01"});
  if(path.includes("/asikon_ai_consents"))return Response.json([]);
  if(path.includes("/rpc/asikon_begin_ai_request")){reservations++;return Response.json({status:"new"});}
  if(path.includes("generativelanguage.googleapis.com")||path.includes("api.groq.com")){modelCalls++;return Response.json({});}
  throw new Error("Unexpected request "+path);
 });
 const response=await worker.fetch(request("ai-chat",{
  request_id:"77777777-7777-4777-8777-777777777777",session_id:session,content:"Help me"
 }),envBase());
 const body=await response.json();
 assert.equal(response.status,428);
 assert.equal(body.code,"ai_consent_required");
 assert.equal(reservations,0);
 assert.equal(modelCalls,0);
});

test("student can save explicit provider consent without exposing provider keys",async t=>{
 let savedConsent=false;
 t.mock.method(globalThis,"fetch",async(url,options={})=>{
  const path=String(url);
  if(path.endsWith("/auth/v1/user"))return Response.json({id:uid,email_confirmed_at:"2026-01-01"});
  if(path.includes("/rpc/asikon_save_ai_consent")){
   savedConsent=JSON.parse(options.body).p_version===consentVersion;
   return Response.json({consented:true});
  }
  throw new Error("Unexpected request "+path);
 });
 const response=await worker.fetch(request("ai-chat",{action:"consent",accepted:true,version:consentVersion}),envBase());
 assert.equal(response.status,200);
 assert.equal((await response.json()).consented,true);
 assert.equal(savedConsent,true);
});

test("no provider keys produce an explicit unconfigured status",async t=>{
 t.mock.method(globalThis,"fetch",async(url,options={})=>commonSupabase(url,options));
 const env=envBase();delete env.GEMINI_API_KEY;delete env.GROQ_API_KEY;
 const response=await worker.fetch(request("ai-chat",null,"GET"),env);
 const body=await response.json();
 assert.equal(response.status,200);
 assert.equal(body.configured,false);
 assert.equal(body.ai_available,false);
 assert.deepEqual(body.providers,[]);
});
