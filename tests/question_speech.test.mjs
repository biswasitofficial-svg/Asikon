import test from "node:test";
import assert from "node:assert/strict";
import { synthesizeQuestion } from "../docs/student-app/src/server/question-speech.mjs";

const args = {question:"আজ ২ < ৩ & শেখা কেমন?",language:"bn",region:"eastus",apiKey:"fixture-only"};
const audio = new Uint8Array([255,251,144,0,0,0,0,0,0,0,0,0]);
const media = bytes=>new Response(bytes,{headers:{"Content-Type":"audio/mpeg"}});

test("Bangla synthesis uses Nabanita, escapes question XML and keeps credentials server-side",async()=>{
  const result=await synthesizeQuestion({...args,fetchImpl:async(url, init)=>{
    assert.equal(url,"https://eastus.tts.speech.microsoft.com/cognitiveservices/v1");
    assert.equal(init.method,"POST");
    assert.equal(init.redirect,"error");
    assert.ok(init.signal instanceof AbortSignal);
    assert.equal(init.headers["Ocp-Apim-Subscription-Key"],"fixture-only");
    assert.match(init.body,/bn-BD-NabanitaNeural/);
    assert.match(init.body,/২ &lt; ৩ &amp;/);
    assert.doesNotMatch(init.body,/fixture-only/);
    return media(audio);
  }});
  assert.deepEqual(result,audio);
});

test("missing configuration, malformed region and invalid question make no provider call",async()=>{
  const fetchImpl=()=>assert.fail("provider must not be called");
  for (const change of [{apiKey:""},{region:"eastus/../"},{region:"eastus.evil.invalid"},{language:"__proto__"},{question:"a".repeat(501)}]) {
    await assert.rejects(synthesizeQuestion({...args,...change,fetchImpl}),/configuration|Invalid speech/);
  }
});

test("refusals and invalid or oversized response audio fail without revealing response bodies",async()=>{
  for (const [response, message] of [
    [new Response("private response",{status:429}),/quota reached/],
    [new Response("private response",{status:401}),/refused/],
    [new Response("private response",{status:200}),/valid MP3/],
    [media(new Uint8Array(320001)),/size limit/],
    [media(new Uint8Array(12)),/valid MP3/],
  ]) {
    await assert.rejects(synthesizeQuestion({...args,fetchImpl:async()=>response}),message);
  }
});
