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
  ASIKON_FREE_AI_VERIFIED: "false",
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

test("voice-turn sends redacted learning text to Gemini first and returns spoken tutor feedback", async t => {
  let providerBody;
  const calls = authAndReservationMock(t, async (target, options) => {
    if (target.hostname === "generativelanguage.googleapis.com") {
      providerBody = JSON.parse(options.body);
      return Response.json({candidates:[{content:{parts:[{text:"ভালো, ৫/৬ ঠিক হয়েছে। কোন ধাপে লব সমান করলেন?"}]}}]});
    }
    assert.fail("Gemini should answer before the Groq fallback is needed.");
  });

  const response = await worker.fetch(request(turn()), env);
  assert.equal(response.status,200);
  assert.deepEqual(await response.json(),{question:"ভালো, ৫/৬ ঠিক হয়েছে। কোন ধাপে লব সমান করলেন?"});
  assert.equal(calls.filter(c=>c.url.includes("asikon_reserve_call_turn")).length,1);
  const serialized = JSON.stringify(providerBody);
  for (const privateValue of [userId,"Amina","Rahman","amina@example.com","7654321"]) {
    assert.equal(serialized.includes(privateValue),false,privateValue);
  }
  assert.match(providerBody.systemInstruction.parts[0].text,/teaching feedback/i);
  assert.match(providerBody.systemInstruction.parts[0].text,/follow-up question/i);
  assert.match(serialized,/Fractions/);
  assert.match(serialized,/৫\/৬/);
});

test("voice-turn falls back from Gemini to Groq when Gemini is unavailable", async t => {
  const providers=[];
  authAndReservationMock(t, async target => {
    if (target.hostname === "generativelanguage.googleapis.com") {
      providers.push("gemini");
      return Response.json({error:{message:"quota"}},{status:429});
    }
    if (target.hostname === "api.groq.com") {
      providers.push("groq");
      return Response.json({choices:[{message:{content:"Try checking the common denominator."}}]});
    }
    assert.fail("Unexpected provider: " + target.href);
  });

  const response = await worker.fetch(request(turn()), env);
  assert.equal(response.status,200);
  assert.deepEqual(await response.json(),{question:"Try checking the common denominator."});
  assert.deepEqual(providers,["gemini","groq"]);
});

test("voice-turn returns the prepared-question fallback when providers fail", async t => {
  const providers=[];
  authAndReservationMock(t, async target => {
    if (target.hostname === "generativelanguage.googleapis.com") {
      providers.push("gemini");
      return Response.json({error:{message:"quota"}},{status:429});
    }
    if (target.hostname === "api.groq.com") {
      providers.push("groq");
      return Response.json({error:{message:"unavailable"}},{status:503});
    }
    assert.fail("Unexpected provider: " + target.href);
  });
  t.mock.method(console,"warn",()=>{});

  const response = await worker.fetch(request(turn()), env);
  assert.equal(response.status,200);
  assert.deepEqual(await response.json(),{question:null});
  assert.deepEqual(providers,["gemini","groq"]);
});

test("voice-turn stops before providers when the server-side turn quota is exhausted", async t => {
  const calls=[];
  t.mock.method(globalThis,"fetch",async url=>{
    const target=new URL(String(url));calls.push(target.pathname);
    if(target.pathname==="/auth/v1/user")return Response.json({id:userId,email_confirmed_at:"2026-01-01"});
    if(target.pathname.endsWith("/rpc/asikon_reserve_call_turn"))return Response.json(false);
    assert.fail("No provider should be called after a quota denial.");
  });
  const response=await worker.fetch(request(turn()),env);
  assert.equal(response.status,200);
  assert.deepEqual(await response.json(),{question:null});
  assert.deepEqual(calls,["/auth/v1/user","/rest/v1/rpc/asikon_reserve_call_turn"]);
});

test("voice-turn does not consume a turn when no free provider is configured", async t => {
  let reservations = 0;
  t.mock.method(globalThis,"fetch",async url=>{
    const target=new URL(String(url));
    if(target.pathname==="/auth/v1/user")return Response.json({id:userId,email_confirmed_at:"2026-01-01"});
    if(target.pathname.endsWith("/rpc/asikon_reserve_call_turn"))reservations++;
    assert.fail("No quota reservation or provider call is expected without a configured provider.");
  });
  const response=await worker.fetch(request(turn()),{
    ...env,
    GEMINI_API_KEY:undefined,
    GROQ_API_KEY:undefined,
    ASIKON_FREE_AI_VERIFIED:"false",
    AI:undefined,
  });
  assert.equal(response.status,200);
  assert.deepEqual(await response.json(),{question:null});
  assert.equal(reservations,0);
});

test("voice-turn rejects non-POST methods", async () => {
  const response=await worker.fetch(request({}, "GET"),env);
  assert.equal(response.status,405);
  assert.deepEqual(await response.json(),{error:"Method not allowed."});
});

test("paid OpenAI Realtime voice-session endpoint is not exposed", async () => {
  const response=await worker.fetch(new Request("https://asikon.test/api/voice-session"),env);
  assert.equal(response.status,404);
  assert.deepEqual(await response.json(),{error:"API route not found."});
});
