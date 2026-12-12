import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { complete } from "../docs/lib/llm.mjs";

const require=createRequire(import.meta.url);
const handler=require("../docs/api/ai-chat.js");
function responseMock(){
  return {headers:{},statusCode:200,body:null,setHeader(k,v){this.headers[k]=v;},status(n){this.statusCode=n;return this;},json(value){this.body=value;return this;}};
}
function withEnv(values,fn){
  const previous={};
  for(const [key,value] of Object.entries(values)){previous[key]=process.env[key];if(value===undefined)delete process.env[key];else process.env[key]=value;}
  return Promise.resolve().then(fn).finally(()=>{for(const [key,value] of Object.entries(previous)){if(value===undefined)delete process.env[key];else process.env[key]=value;}});
}
test("Vercel gateway falls back from Gemini 429 to Groq and returns a real reply",async()=>{
  const original=globalThis.fetch;let gemini=0,groq=0;
  globalThis.fetch=async url=>{
    if(String(url).includes("/auth/v1/user"))return new Response(JSON.stringify({id:"00000000-0000-4000-8000-000000000001",email_confirmed_at:"2026-01-01"}),{status:200});
    if(String(url).includes("generativelanguage.googleapis.com")){gemini++;return new Response("{}",{status:429});}
    if(String(url).includes("api.groq.com")){groq++;return new Response(JSON.stringify({choices:[{message:{content:"Try this first step."}}]}),{status:200,headers:{"Content-Type":"application/json"}});}
    throw new Error("Unexpected network request: "+url);
  };
  try{
    const result=await complete({system:"Tutor",messages:[{role:"user",content:"Help me"}],maxTokens:400,env:{LLM_PROVIDERS:"gemini,groq",GEMINI_API_KEY:"test",GEMINI_MODEL:"gemini-test",GROQ_API_KEY:"test",GROQ_MODEL:"groq-test"}});
    assert.equal(result.text,"Try this first step.");assert.equal(result.provider,"groq");assert.equal(gemini,1);assert.equal(groq,1);
  }finally{globalThis.fetch=original;}
});
test("Vercel AI readiness requires a free provider and the quota service secret",async()=>{
  const original=globalThis.fetch;
  globalThis.fetch=async url=>new Response(JSON.stringify({id:"00000000-0000-4000-8000-000000000001",email_confirmed_at:"2026-01-01"}),{status:200});
  try{
    await withEnv({SUPABASE_URL:"https://supabase.test",SUPABASE_PUBLISHABLE_KEY:"public",SUPABASE_SERVICE_ROLE_KEY:"service",LLM_PROVIDERS:"gemini,groq",GEMINI_API_KEY:undefined,GEMINI_MODEL:undefined,GROQ_API_KEY:undefined,GROQ_MODEL:undefined,OPENAI_API_KEY:undefined},async()=>{
      const res=responseMock();await handler({method:"GET",headers:{authorization:"Bearer test"}},res);
      assert.equal(res.statusCode,200);assert.equal(res.body.provider_configured,false);assert.equal(res.body.quota_configured,true);assert.equal(res.body.configured,false);
    });
    await withEnv({SUPABASE_URL:"https://supabase.test",SUPABASE_PUBLISHABLE_KEY:"public",SUPABASE_SERVICE_ROLE_KEY:"service",LLM_PROVIDERS:"gemini,groq",GEMINI_API_KEY:"test",GEMINI_MODEL:"gemini-test",OPENAI_API_KEY:undefined},async()=>{
      const res=responseMock();await handler({method:"GET",headers:{authorization:"Bearer test"}},res);
      assert.equal(res.statusCode,200);assert.equal(res.body.provider_configured,true);assert.equal(res.body.quota_configured,true);assert.equal(res.body.configured,true);
    });
  }finally{globalThis.fetch=original;}
});
test("Vercel rejects an unconfigured AI request before reserving or calling a provider",async()=>{
  const original=globalThis.fetch;let calls=0;
  globalThis.fetch=async url=>{calls++;return new Response(JSON.stringify({id:"00000000-0000-4000-8000-000000000001",email_confirmed_at:"2026-01-01"}),{status:200});};
  try{
    await withEnv({SUPABASE_URL:"https://supabase.test",SUPABASE_PUBLISHABLE_KEY:"public",SUPABASE_SERVICE_ROLE_KEY:"service",LLM_PROVIDERS:"gemini,groq",GEMINI_API_KEY:undefined,GEMINI_MODEL:undefined,GROQ_API_KEY:undefined,GROQ_MODEL:undefined,OPENAI_API_KEY:undefined},async()=>{
      const res=responseMock();await handler({method:"POST",headers:{authorization:"Bearer test"},body:{request_id:"00000000-0000-4000-8000-000000000002",session_id:"00000000-0000-4000-8000-000000000003",content:"Help"}},res);
      assert.equal(res.statusCode,503);assert.match(res.body.error,/AI tutor is not connected/i);assert.equal(calls,1);
    });
  }finally{globalThis.fetch=original;}
});
