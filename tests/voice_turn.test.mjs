import test from "node:test";
import assert from "node:assert/strict";
import worker from "../docs/student-app/worker.mjs";

const userId = "11111111-1111-4111-8111-111111111111";
const callId = "22222222-2222-4222-8222-222222222222";
const requestId = "33333333-3333-4333-8333-333333333333";
const env = {
  SUPABASE_URL: "https://asikon-test.supabase.co",
  SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test_key",
  FREE_LLM_PROVIDER: "gemini-groq",
  GEMINI_API_KEY: "gemini-test-key",
  GROQ_API_KEY: "groq-test-key",
  ASIKON_FREE_AI_VERIFIED: "true",
  ASIKON_STUDENT_VOICE_FREE_VERIFIED: "true",
  AI: {run: async () => assert.fail("Workers AI must not be called when its fallback is disabled")},
};

function request(body, method = "POST") {
  return new Request("https://asikon.test/api/voice-turn", {
    method,
    headers: {Authorization: "Bearer student-token", "Content-Type": "application/json"},
    body: method === "POST" ? JSON.stringify(body) : undefined,
  });
}

const turn = (overrides = {}) => ({
  consent: true,
  call_id: callId,
  request_id: requestId,
  language: "bn",
  topic: "Fractions",
  question: "১/২ + ১/৩ কত?",
  answer: "আমার নাম Amina Rahman, email amina@example.com, student id: 7654321। উত্তর ৫/৬।",
  ...overrides,
});

function authAndReservationMock(t, provider) {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, options = {}) => {
    const target = new URL(String(url));
    calls.push({url: target.href, options});
    if (target.pathname === "/auth/v1/user") {
      return Response.json({
        id: userId,
        email: "amina@example.com",
        user_metadata: {full_name: "Amina Rahman"},
        email_confirmed_at: "2026-01-01",
      });
    }
    if (target.pathname.endsWith("/rpc/asikon_reserve_call_turn")) {
      return Response.json(true);
    }
    if (provider) return provider(target, options, calls);
    assert.fail("Unexpected request: " + target.href);
  });
  return calls;
}

test("voice-turn requires authentication, explicit consent and valid request fields", async t => {
  let reservationCalls = 0;
  t.mock.method(globalThis, "fetch", async url => {
    const target = new URL(String(url));
    if (target.pathname === "/auth/v1/user") {
      return Response.json({id:userId,email_confirmed_at:"2026-01-01"});
    }
    if (target.pathname.endsWith("/rpc/asikon_reserve_call_turn")) reservationCalls++;
    assert.fail("A rejected request must not reserve a turn.");
  });

  const anonymous = await worker.fetch(new Request("https://asikon.test/api/voice-turn", {
    method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(turn()),
  }), env);
  assert.equal(anonymous.status,401);

  const noConsent = await worker.fetch(request(turn({consent:false})), env);
  assert.equal(noConsent.status,400);
  assert.match((await noConsent.json()).error,/consent/i);

  const invalid = await worker.fetch(request(turn({language:"fr"})), env);
  assert.equal(invalid.status,400);
  assert.equal(reservationCalls,0);
});

test("student voice stays off until the free plan and student terms are verified", async t => {
  const calls=authAndReservationMock(t);
  const blocked={...env,ASIKON_STUDENT_VOICE_FREE_VERIFIED:"false"};
  assert.deepEqual(await (await worker.fetch(request(null,"GET"),blocked)).json(),{available:false});
  assert.equal((await worker.fetch(request(turn()),blocked)).status,503);
  assert.equal(calls.length,2,"Only authentication should run");
});

test("student voice sends redacted Bangla text to Workers AI only", async t => {
  const calls=authAndReservationMock(t);
  const response=await worker.fetch(request(turn()),{...env,AI:{async run(model,input){
    assert.equal(model,"@cf/meta/llama-3.1-8b-instruct");
    const serialized=JSON.stringify(input);
    for(const privateValue of [userId,"Amina","Rahman","amina@example.com","7654321"]){
      assert.equal(serialized.includes(privateValue),false,privateValue);
    }
    assert.match(serialized,/৫\/৬/);
    return {response:"ভালো, এবার পদ্ধতিটা বলুন।"};
  }}});
  assert.deepEqual(await response.json(),{question:"ভালো, এবার পদ্ধতিটা বলুন।"});
  assert.equal(calls.length,2);
});

test("free provider exhaustion never falls back to Gemini, Groq or a paid endpoint", async t => {
  const calls=authAndReservationMock(t);
  const response=await worker.fetch(request(turn()),{...env,AI:{run:async()=>{throw new Error("Free quota exhausted");}}});
  assert.equal(response.status,503);
  assert.equal(calls.length,2);
});
