import test from "node:test";
import assert from "node:assert/strict";
import { complete, hasProvider } from "../docs/lib/llm.mjs";

test("LLM gateway falls back from Gemini HTTP 429 to Groq and caps context/output", async () => {
  const calls=[];
  const env={
    LLM_PROVIDERS:"gemini,groq,workers-ai",
    GEMINI_API_KEY:"test-gemini-key",GEMINI_MODEL:"gemini-test-model",
    GROQ_API_KEY:"test-groq-key",GROQ_MODEL:"groq-test-model",
  };
  const fetchImpl=async(url,options)=>{
    calls.push({url:String(url),body:JSON.parse(options.body)});
    if(calls.length===1)return new Response(JSON.stringify({error:{message:"rate limited"}}),{status:429});
    return Response.json({choices:[{message:{content:"Try one small step first."}}]});
  };
  const messages=Array.from({length:12},(_,i)=>({role:i%2?"assistant":"user",content:"turn-"+i}));
  const result=await complete({system:"Tutor system",messages,maxTokens:900},{env,fetchImpl});
  assert.equal(result.provider,"groq");
  assert.equal(result.model,"groq-test-model");
  assert.equal(result.text,"Try one small step first.");
  assert.equal(calls.length,2);
  assert.match(calls[0].url,/generativelanguage.googleapis.com/);
  assert.match(calls[1].url,/api.groq.com/);
  assert.equal(calls[1].body.max_tokens,400);
  assert.equal(calls[1].body.messages.length,9);
  assert.equal(calls[1].body.messages[1].content,"turn-4");
  assert.equal(calls[1].body.messages.at(-1).content,"turn-11");
});

test("LLM gateway returns a bilingual fallback when no provider is configured", async () => {
  assert.equal(hasProvider({}),false);
  const result=await complete({system:"Tutor",messages:[]},{env:{},fetchImpl:async()=>{throw new Error("should not be called");}});
  assert.equal(result.provider,"fallback");
  assert.equal(result.model,"unavailable");
  assert.match(result.text,/একটু পরে আবার চেষ্টা করুন/);
});

test("Workers AI is used only when its binding and model are configured", async () => {
  let called=0;
  const env={LLM_PROVIDERS:"workers-ai",WORKERS_AI_MODEL:"@cf/test/model",AI:{run:async(model,input)=>{called++;assert.equal(model,"@cf/test/model");assert.equal(input.max_tokens,400);return {response:"Workers reply"};}}};
  const result=await complete({system:"Tutor",messages:[{role:"user",content:"Hello"}]},{env});
  assert.equal(result.provider,"workers-ai");
  assert.equal(result.text,"Workers reply");
  assert.equal(called,1);
});
