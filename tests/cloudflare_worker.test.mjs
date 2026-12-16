import test from "node:test";
import assert from "node:assert/strict";
import worker from "../docs/student-app/worker.mjs";
import { readFile } from "node:fs/promises";

const wranglerConfig = JSON.parse(
  await readFile(new URL("../docs/wrangler.jsonc", import.meta.url), "utf8"),
);
const publicEnv = {
  SUPABASE_URL: "https://asikon-test.supabase.co",
  SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test_key",
  SUPABASE_SERVICE_ROLE_KEY: "server-only-test-secret",
  OPENAI_API_KEY: "server-only-openai-test-secret",
  ASSETS: {
    fetch: async () => new Response("static app shell", { status: 200 }),
  },
};

test("keeps the production Cloudflare Worker pointed at the isolated student app", () => {
  assert.equal(wranglerConfig.name, "asikon");
  assert.equal(wranglerConfig.main, "./student-app/worker.mjs");
  assert.equal(wranglerConfig.assets?.directory, "./dist");
  assert.equal("ASIKON_LANDING" in (wranglerConfig.vars || {}), false);
});

test("declares Supabase connection values as Cloudflare Worker runtime variables", () => {
  assert.match(wranglerConfig.vars?.SUPABASE_URL || "", /^https:\/\/[a-z0-9-]+\.supabase\.co$/);
  assert.match(wranglerConfig.vars?.SUPABASE_PUBLISHABLE_KEY || "", /^sb_publishable_/);
  assert.equal("SUPABASE_SERVICE_ROLE_KEY" in (wranglerConfig.vars || {}), false);
  assert.equal("OPENAI_API_KEY" in (wranglerConfig.vars || {}), false);
  assert.equal("GEMINI_API_KEY" in (wranglerConfig.vars || {}), false);
  assert.equal("GROQ_API_KEY" in (wranglerConfig.vars || {}), false);
});

test("serves the generated static app through the ASSETS binding", async () => {
  const response = await worker.fetch(new Request("https://asikon.test/"), publicEnv);
  assert.equal(response.status, 200);
  assert.equal(await response.text(), "static app shell");
});

test("exposes only the Supabase publishable key from the config endpoint", async () => {
  const response = await worker.fetch(
    new Request("https://asikon.test/api/config"),
    publicEnv,
  );
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.configured, true);
  assert.equal(body.supabaseUrl, publicEnv.SUPABASE_URL);
  assert.equal(body.supabaseKey, publicEnv.SUPABASE_PUBLISHABLE_KEY);
  assert.equal(JSON.stringify(body).includes(publicEnv.SUPABASE_SERVICE_ROLE_KEY), false);
  assert.equal(JSON.stringify(body).includes(publicEnv.OPENAI_API_KEY), false);
  assert.match(response.headers.get("cache-control"), /no-store/);
});

test("returns a safe unconfigured response when Supabase variables are missing", async () => {
  const response = await worker.fetch(
    new Request("https://asikon.test/api/config"),
    { ASSETS: publicEnv.ASSETS },
  );
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { configured: false });
});

test("rejects unknown API paths without falling through to static assets", async () => {
  const response = await worker.fetch(
    new Request("https://asikon.test/api/not-a-route"),
    publicEnv,
  );
  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), { error: "API route not found." });
});

test("requires a signed-in user for student operations", async () => {
  const response = await worker.fetch(
    new Request("https://asikon.test/api/student", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "daily-plan" }),
    }),
    publicEnv,
  );
  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { error: "Please sign in." });
});

test("AI status reports only the configured free provider chain without exposing credentials", async t => {
  t.mock.method(globalThis, "fetch", async url => {
    if (String(url).endsWith("/auth/v1/user")) {
      return Response.json({id:"student",email_confirmed_at:"2026-01-01"});
    }
    assert.match(String(url), /rpc\/asikon_chat_allowance$/);
    return Response.json({remaining:20});
  });
  const env = {
    ...publicEnv,
    FREE_LLM_PROVIDER:"gemini-groq",
    ASIKON_FREE_AI_VERIFIED:"true",
    GEMINI_API_KEY:"private-gemini-test",
    GROQ_API_KEY:"private-groq-test",
    AI:{run:async()=>({response:"test"})},
  };
  const response = await worker.fetch(new Request("https://asikon.test/api/ai-chat", {
    headers:{authorization:"Bearer test"},
  }), env);
  const body = await response.json();
  assert.equal(response.status,200);
  assert.equal(body.configured,true);
  assert.equal(body.mode,"ai");
  assert.equal(body.provider,"Gemini → Groq → Cloudflare Workers AI");
  assert.deepEqual(body.missing_configuration,[]);
  assert.deepEqual(body.provider_checks,{gemini:true,groq:true,personal_api:false,cloudflare_workers_ai:true});
  assert.equal(JSON.stringify(body).includes("private-gemini-test"),false);
  assert.equal(JSON.stringify(body).includes("private-groq-test"),false);
});

test("enforces methods for API endpoints", async () => {
  const response = await worker.fetch(
    new Request("https://asikon.test/api/student"),
    publicEnv,
  );
  assert.equal(response.status, 405);
  assert.deepEqual(await response.json(), { error: "Method not allowed." });
});

test("pilot rejects a paid voice offer even with provider credentials", async t => {
  const urls=[];
  t.mock.method(globalThis,"fetch",async url=>{
    urls.push(String(url));
    return Response.json({id:"11111111-1111-4111-8111-111111111111",email_confirmed_at:"2026-01-01"});
  });
  const response=await worker.fetch(new Request("https://app.example/api/voice-session",{
    method:"POST",headers:{Authorization:"Bearer example","Content-Type":"application/json"},
    body:JSON.stringify({sdp:"v=0",consent:true})
  }),publicEnv);
  assert.equal(response.status,503);
  assert.ok(urls.every(url=>url.endsWith("/auth/v1/user")));
});

test("existing student worker keeps its current /about redirect", async () => {
  const response = await worker.fetch(
    new Request("https://asikon.asikon.workers.dev/about"),
    publicEnv,
  );
  assert.equal(response.status, 302);
  assert.equal(response.headers.get("location"), "https://asikon.vercel.app/");
});


test("stable Android download route redirects without caching and serves the current APK as an attachment", async () => {
  const download = await worker.fetch(
    new Request("https://asikon.asikon.workers.dev/download/android"),
    publicEnv,
  );
  assert.equal(download.status, 302);
  assert.equal(download.headers.get("location"), "https://asikon.asikon.workers.dev/about-static/Asikon.apk");
  assert.match(download.headers.get("cache-control") || "", /no-store/);

  const apk = await worker.fetch(
    new Request("https://asikon.asikon.workers.dev/about-static/Asikon.apk"),
    publicEnv,
  );
  assert.equal(apk.status, 200);
  assert.equal(apk.headers.get("content-type"), "application/vnd.android.package-archive");
  assert.match(apk.headers.get("content-disposition") || "", /attachment; filename="Asikon\.apk"/);
  assert.match(apk.headers.get("cache-control") || "", /no-store/);
});

test("release metadata is never cached by the Cloudflare Worker", async () => {
  const response = await worker.fetch(
    new Request("https://asikon.asikon.workers.dev/release.json"),
    publicEnv,
  );
  assert.equal(response.status, 200);
  assert.match(response.headers.get("cache-control") || "", /no-store/);
});

test("unverified billing never invokes the model and an exhausted chat quota returns 429",async t=>{
  let limited=false;
  t.mock.method(globalThis,"fetch",async url=>{
    if(String(url).endsWith("/auth/v1/user"))return Response.json({id:"student",email_confirmed_at:"2026-01-01"});
    assert.match(String(url),/rpc\/asikon_guided_chat$/);
    return Response.json(limited?{status:"limited"}:{status:"completed",reply:"Guided practice"});
  });
  const env={...publicEnv,AI:{run:()=>assert.fail("unverified model invoked")}};
  const submit=()=>worker.fetch(new Request("https://asikon.test/api/ai-chat",{method:"POST",headers:{authorization:"Bearer test"},body:JSON.stringify({session_id:crypto.randomUUID(),request_id:crypto.randomUUID(),content:"fractions"})}),env);
  assert.equal((await (await submit()).json()).reply,"Guided practice");
  limited=true;assert.equal((await submit()).status,429);
});

test("call turns fall back to the prepared question when the free provider is unavailable",async t=>{
  const paths=[];
  t.mock.method(globalThis,"fetch",async url=>{
    paths.push(new URL(url).pathname);
    return Response.json(paths.length===1?{id:"student",email_confirmed_at:"2026-01-01"}:true);
  });
  const env={...publicEnv,ASIKON_FREE_AI_VERIFIED:"true",AI:{run:async()=>{throw Error("quota");}}};
  const result=await worker.fetch(new Request("https://asikon.test/api/ai-chat",{method:"POST",headers:{authorization:"Bearer test"},body:JSON.stringify({action:"call-turn",call_id:crypto.randomUUID(),request_id:crypto.randomUUID(),topic:"Fractions",question:"Explain halves",answer:"One of two equal parts"})}),env);
  assert.deepEqual(await result.json(),{question:null});
  assert.deepEqual(paths,["/auth/v1/user","/rest/v1/rpc/asikon_get_ai_credential","/rest/v1/rpc/asikon_reserve_call_turn"]);
});


test("gemini-groq mode sends sanitized learning content only to the Gemini provider", async (t) => {
  const userId = "11111111-1111-4111-8111-111111111111";
  const sessionId = "22222222-2222-4222-8222-222222222222";
  const requestId = "33333333-3333-4333-8333-333333333333";
  let providerBody, savedReply;
  const expected = "numerator and denominator".padEnd(7999,"x") + "🙂";
  t.mock.method(globalThis, "fetch", async (url, options = {}) => {
    const target = new URL(String(url));
    if (target.hostname === "generativelanguage.googleapis.com") {
      providerBody = JSON.parse(options.body);
      return Response.json({
        candidates: [{content: {parts: [{text: expected + "extra"}]}}],
      });
    }
    if (target.pathname === "/auth/v1/user") {
      return Response.json({
        id: userId,
        email: "amina@example.com",
        user_metadata: {full_name: "Amina Rahman"},
        email_confirmed_at: "2026-01-01",
      });
    }
    if (target.pathname.endsWith("/rpc/asikon_begin_ai_request")) {
      return Response.json({status: "new"});
    }
    if (target.pathname.includes("/asikon_conversation_sessions")) {
      return Response.json([{topic_id: "topic-id"}]);
    }
    if (target.pathname.includes("/asikon_messages")) {
      return Response.json([{
        role: "user",
        content: "My name is Amina Rahman. Email amina@example.com. Student ID: 7654321. Auth UUID 44444444-4444-4444-8444-444444444444. Please explain fractions.",
      }]);
    }
    if (target.pathname.includes("/asikon_topics")) {
      return Response.json([{id: "topic-id", title: "Fractions"}]);
    }
    if (target.pathname.includes("/asikon_tasks")) {
      return Response.json([{title: "Practice fractions", reason: "Compare numerator and denominator."}]);
    }
    if (target.pathname.endsWith("/rpc/asikon_finish_ai_request")) {
      savedReply = JSON.parse(options.body).p_reply;
      return new Response(null,{status:204});
    }
    assert.fail("Unexpected request: " + target.href);
  });

  const response = await worker.fetch(new Request("https://asikon.test/api/ai-chat", {
    method: "POST",
    headers: {authorization: "Bearer test"},
    body: JSON.stringify({
      session_id: sessionId,
      request_id: requestId,
      content: "Please explain fractions.",
    }),
  }), {
    ...publicEnv,
    FREE_LLM_PROVIDER: "gemini-groq",
    GEMINI_API_KEY: "gemini-test-key",
    ASIKON_FREE_AI_VERIFIED: "false",
  });

  assert.equal(response.status, 200);
  assert.equal(savedReply === expected, true, "preserve 8000 Unicode characters");
  assert.equal((await response.json()).reply, savedReply);
  assert.ok(providerBody);
  const serialized = JSON.stringify(providerBody);
  for (const privateValue of [
    "Amina",
    "Rahman",
    "amina@example.com",
    userId,
    "44444444-4444-4444-8444-444444444444",
    "7654321",
  ]) {
    assert.equal(serialized.includes(privateValue), false, privateValue);
  }
  const sentLearningContent = JSON.parse(providerBody.contents[0].parts[0].text);
  assert.equal(sentLearningContent.topic, "Fractions");
  assert.match(sentLearningContent.recentMessages[0].content, /fractions/i);
  assert.match(sentLearningContent.openTasks[0].reason, /numerator/);
});

test("default provider selection keeps the existing Workers AI call-turn path", async (t) => {
  let aiCalls = 0;
  const paths = [];
  t.mock.method(globalThis, "fetch", async (url) => {
    paths.push(String(url));
    return Response.json(paths.length === 1
      ? {id: "student", email_confirmed_at: "2026-01-01"}
      : true);
  });
  const response = await worker.fetch(new Request("https://asikon.test/api/ai-chat", {
    method: "POST",
    headers: {authorization: "Bearer test"},
    body: JSON.stringify({
      action: "call-turn",
      call_id: crypto.randomUUID(),
      request_id: crypto.randomUUID(),
      topic: "Fractions",
      question: "Explain halves",
      answer: "One of two equal parts",
    }),
  }), {
    ...publicEnv,
    ASIKON_FREE_AI_VERIFIED: "true",
    AI: {run: async (model) => {
      aiCalls += 1;
      assert.equal(model, "@cf/meta/llama-3.1-8b-instruct");
      return {response: "What makes the two parts equal?"};
    }},
  });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {question: "What makes the two parts equal?"});
  assert.equal(aiCalls, 1);
  assert.equal(paths.length, 3);
  assert.ok(paths.every((path) => !path.includes("generativelanguage") && !path.includes("groq")));
});


test("gemini-groq chat returns guided-practice fallback and logs provider failures only", async (t) => {
  const warnings = [];
  t.mock.method(console, "warn", (...args) => warnings.push(args));
  t.mock.method(globalThis, "fetch", async (url) => {
    const target = new URL(String(url));
    if (target.hostname === "generativelanguage.googleapis.com") {
      return new Response("Gemini unavailable", {status: 503});
    }
    if (target.hostname === "api.groq.com") {
      return new Response("Groq unavailable", {status: 503});
    }
    if (target.pathname === "/auth/v1/user") {
      return Response.json({
        id: "11111111-1111-4111-8111-111111111111",
        email: "learner@example.com",
        user_metadata: {full_name: "Amina Rahman"},
        email_confirmed_at: "2026-01-01",
      });
    }
    if (target.pathname.endsWith("/rpc/asikon_begin_ai_request")) {
      return Response.json({status: "new"});
    }
    if (target.pathname.includes("/asikon_conversation_sessions")) {
      return Response.json([{topic_id: "topic-id"}]);
    }
    if (target.pathname.includes("/asikon_messages")) {
      return Response.json([{
        role: "user",
        content: "My private learning note is never-log-this-learner-content. Please explain fractions.",
      }]);
    }
    if (target.pathname.includes("/asikon_topics")) {
      return Response.json([{id: "topic-id", title: "Fractions"}]);
    }
    if (target.pathname.includes("/asikon_tasks")) {
      return Response.json([]);
    }
    if (target.pathname.endsWith("/rpc/asikon_finish_ai_request")) {
      return Response.json(true);
    }
    assert.fail("Unexpected request: " + target.href);
  });

  const response = await worker.fetch(new Request("https://asikon.test/api/ai-chat", {
    method: "POST",
    headers: {authorization: "Bearer test"},
    body: JSON.stringify({
      session_id: "22222222-2222-4222-8222-222222222222",
      request_id: "33333333-3333-4333-8333-333333333333",
      content: "Please explain fractions.",
    }),
  }), {
    ...publicEnv,
    FREE_LLM_PROVIDER: "gemini-groq",
    GEMINI_API_KEY: "gemini-test-key",
    GROQ_API_KEY: "groq-test-key",
    ASIKON_FREE_AI_VERIFIED: "true",
    AI: {run: async () => {throw new Error("Workers AI quota unavailable");}},
  });

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    reply: "Guided practice · Fractions. Explain one example and identify the step you found difficult. Open Guided practice for a scored question and hint.",
  });
  assert.equal(warnings.length, 1);
  assert.equal(warnings[0][0], "[Asikon] Free tutor providers failed:");
  assert.deepEqual(warnings[0][1], [
    {provider: "gemini", message: "Gemini returned HTTP 503."},
    {provider: "groq", message: "Groq returned HTTP 503."},
    {provider: "workers-ai", message: "Workers AI quota unavailable"},
  ]);
  assert.equal(JSON.stringify(warnings).includes("never-log-this-learner-content"), false);
  assert.equal(JSON.stringify(warnings).includes("learner@example.com"), false);
});

test("gemini-groq follow-up returns a null question when all providers fail", async (t) => {
  t.mock.method(globalThis, "fetch", async (url) => {
    const target = new URL(String(url));
    if (target.hostname === "generativelanguage.googleapis.com") {
      return new Response("Gemini unavailable", {status: 503});
    }
    if (target.hostname === "api.groq.com") {
      return new Response("Groq unavailable", {status: 503});
    }
    if (target.pathname === "/auth/v1/user") {
      return Response.json({id: "student", email_confirmed_at: "2026-01-01"});
    }
    if (target.pathname.endsWith("/rpc/asikon_reserve_call_turn")) {
      return Response.json(true);
    }
    assert.fail("Unexpected request: " + target.href);
  });

  const response = await worker.fetch(new Request("https://asikon.test/api/ai-chat", {
    method: "POST",
    headers: {authorization: "Bearer test"},
    body: JSON.stringify({
      action: "call-turn",
      call_id: "44444444-4444-4444-8444-444444444444",
      request_id: "55555555-5555-4555-8555-555555555555",
      topic: "Fractions",
      question: "Explain halves",
      answer: "One of two equal parts",
      language: "en",
    }),
  }), {
    ...publicEnv,
    FREE_LLM_PROVIDER: "gemini-groq",
    GEMINI_API_KEY: "gemini-test-key",
    GROQ_API_KEY: "groq-test-key",
    ASIKON_FREE_AI_VERIFIED: "true",
    AI: {run: async () => {throw new Error("Workers AI quota unavailable");}},
  });

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {question: null});
});


test("AI chat status reports ready only when a real model provider is configured", async t => {
  t.mock.method(globalThis, "fetch", async url => {
    if (String(url).endsWith("/auth/v1/user"))
      return Response.json({id:"student",email_confirmed_at:"2026-01-01"});
    assert.match(String(url), /rpc\/asikon_chat_allowance$/);
    return Response.json({remaining:19});
  });
  const response = await worker.fetch(new Request("https://asikon.test/api/ai-chat", {
    headers:{authorization:"Bearer test"},
  }), {...publicEnv,FREE_LLM_PROVIDER:"gemini-groq",GEMINI_API_KEY:"gemini-test-key"});
  assert.equal(response.status,200);
  const body = await response.json();
  assert.equal(body.remaining,19);
  assert.equal(body.configured,true);
  assert.equal(body.mode,"ai");
  assert.equal(body.provider,"Gemini");
  assert.equal(body.reason,null);
  assert.deepEqual(body.missing_configuration,[]);
  assert.equal(body.provider_checks.gemini,true);
  assert.equal("supabase_service_role" in body.provider_checks,false);
});

test("AI chat status reports guided-only when the selected provider has no usable key", async t => {
  t.mock.method(globalThis, "fetch", async url => {
    if (String(url).endsWith("/auth/v1/user"))
      return Response.json({id:"student",email_confirmed_at:"2026-01-01"});
    assert.match(String(url), /rpc\/asikon_chat_allowance$/);
    return Response.json({remaining:20});
  });
  const response = await worker.fetch(new Request("https://asikon.test/api/ai-chat", {
    headers:{authorization:"Bearer test"},
  }), {...publicEnv,FREE_LLM_PROVIDER:"gemini-groq"});
  assert.equal(response.status,200);
  const body = await response.json();
  assert.equal(body.remaining,20);
  assert.equal(body.configured,false);
  assert.equal(body.mode,"guided-only");
  assert.equal(body.provider,null);
  assert.equal(body.reason,"free-model-provider");
  assert.deepEqual(body.missing_configuration,["free-model-provider"]);
  assert.equal(body.provider_checks.gemini,false);
  assert.equal("supabase_service_role" in body.provider_checks,false);
});

test("AI chat status recognises the explicitly verified Workers AI binding", async t => {
  t.mock.method(globalThis, "fetch", async url => {
    if (String(url).endsWith("/auth/v1/user"))
      return Response.json({id:"student",email_confirmed_at:"2026-01-01"});
    assert.match(String(url), /rpc\/asikon_chat_allowance$/);
    return Response.json({remaining:18});
  });
  const response = await worker.fetch(new Request("https://asikon.test/api/ai-chat", {
    headers:{authorization:"Bearer test"},
  }), {...publicEnv,ASIKON_FREE_AI_VERIFIED:"true",AI:{run:async()=>({response:"ok"})}});
  const body = await response.json();
  assert.equal(body.remaining,18);
  assert.equal(body.configured,true);
  assert.equal(body.mode,"ai");
  assert.equal(body.provider,"Cloudflare Workers AI");
  assert.equal(body.reason,null);
  assert.deepEqual(body.missing_configuration,[]);
  assert.equal(body.provider_checks.cloudflare_workers_ai,true);
});

test("AI chat does not depend on a server-role secret when a free provider is configured", async t => {
  t.mock.method(globalThis, "fetch", async url => {
    if (String(url).endsWith("/auth/v1/user"))
      return Response.json({id:"student",email_confirmed_at:"2026-01-01"});
    assert.match(String(url), /rpc\/asikon_chat_allowance$/);
    return Response.json({remaining:20});
  });
  const response = await worker.fetch(new Request("https://asikon.test/api/ai-chat", {
    headers:{authorization:"Bearer test"},
  }), {...publicEnv,SUPABASE_SERVICE_ROLE_KEY:"sb_secret_bad_checksum",FREE_LLM_PROVIDER:"gemini-groq",GEMINI_API_KEY:"gemini-test-key"});
  const body = await response.json();
  assert.equal(response.status,200);
  assert.equal(body.configured,true);
  assert.equal(body.mode,"ai");
  assert.deepEqual(body.missing_configuration,[]);
  assert.equal(body.provider_checks.gemini,true);
  assert.equal("supabase_service_role" in body.provider_checks,false);
});

test("AI chat GET returns the same status contract for sign-in, email and server errors", async t => {
  const request = headers => worker.fetch(new Request("https://asikon.test/api/ai-chat", {headers}), publicEnv);
  const missing = await request({});
  assert.equal(missing.status,401);
  assert.deepEqual(await missing.json(), {configured:false,mode:"guided-only",reason:"sign-in"});

  t.mock.method(globalThis, "fetch", async () =>
    Response.json({id:"student",email_confirmed_at:null}));
  const unverified = await request({authorization:"Bearer test"});
  assert.equal(unverified.status,403);
  assert.deepEqual(await unverified.json(), {configured:false,mode:"guided-only",reason:"verify-email"});
});

test("AI chat GET reports a server error when the allowance RPC cannot be read", async t => {
  t.mock.method(globalThis, "fetch", async url => {
    if (String(url).endsWith("/auth/v1/user"))
      return Response.json({id:"student",email_confirmed_at:"2026-01-01"});
    return Response.json({message:"database unavailable"},{status:503});
  });
  const response = await worker.fetch(new Request("https://asikon.test/api/ai-chat", {
    headers:{authorization:"Bearer test"},
  }), publicEnv);
  assert.equal(response.status,503);
  assert.deepEqual(await response.json(), {configured:false,mode:"guided-only",reason:"server-error"});
});


test("AI chat remains available without a server-role secret when the student-scoped RPC is enabled", async t => {
  t.mock.method(globalThis, "fetch", async url => {
    if (String(url).endsWith("/auth/v1/user"))
      return Response.json({id:"student",email_confirmed_at:"2026-01-01"});
    assert.match(String(url), /rpc\/asikon_chat_allowance$/);
    return Response.json({remaining:20});
  });
  const {SUPABASE_SERVICE_ROLE_KEY, ...withoutAdminSecret} = publicEnv;
  const response = await worker.fetch(new Request("https://asikon.test/api/ai-chat", {
    headers:{authorization:"Bearer test"},
  }), {...withoutAdminSecret,FREE_LLM_PROVIDER:"gemini-groq",GEMINI_API_KEY:"gemini-test-key"});
  const body = await response.json();
  assert.equal(body.remaining,20);
  assert.equal(body.configured,true);
  assert.equal(body.mode,"ai");
  assert.equal(body.provider,"Gemini");
  assert.equal(body.reason,null);
  assert.deepEqual(body.missing_configuration,[]);
  assert.equal("supabase_service_role" in body.provider_checks,false);
});


async function exerciseAdminVoicePatch(t, serviceKey) {
  const calls = [];
  const sessionId = "22222222-2222-4222-8222-222222222222";
  t.mock.method(globalThis, "fetch", async (url, options = {}) => {
    const target = new URL(String(url));
    calls.push({
      path: target.pathname,
      method: options.method || "GET",
      headers: options.headers || {},
    });
    if (target.pathname === "/auth/v1/user") {
      return Response.json({id:"11111111-1111-4111-8111-111111111111",email_confirmed_at:"2026-01-01"});
    }
    if (target.pathname === "/rest/v1/asikon_voice_sessions") {
      return Response.json([{id:sessionId}]);
    }
    return Response.json([{id:sessionId}]);
  });
  const response = await worker.fetch(new Request("https://asikon.test/api/voice-session", {
    method: "PATCH",
    headers: {authorization:"Bearer student-session-token","Content-Type":"application/json"},
    body: JSON.stringify({session_id:sessionId}),
  }), {...publicEnv,SUPABASE_SERVICE_ROLE_KEY:serviceKey});
  assert.equal(response.status,200);
  const userCall = calls.find(call => call.path === "/auth/v1/user");
  const adminCall = calls.find(call => call.method === "PATCH" && call.path === "/rest/v1/asikon_voice_sessions");
  assert.ok(userCall);
  assert.ok(adminCall);
  assert.equal(userCall.headers.apikey,publicEnv.SUPABASE_PUBLISHABLE_KEY);
  assert.equal(userCall.headers.Authorization,"Bearer student-session-token");
  return adminCall.headers;
}

test("Supabase sb_secret_ admin calls send only the apikey header", async t => {
  const secret = "sb_secret_test_key";
  const headers = await exerciseAdminVoicePatch(t,secret);
  assert.equal(headers.apikey,secret);
  assert.equal(headers.Authorization,undefined);
});

test("legacy service_role JWT admin calls retain both headers", async t => {
  const legacy = "eyJhbGciOiJIUzI1NiJ9.test.signature";
  const headers = await exerciseAdminVoicePatch(t,legacy);
  assert.equal(headers.apikey,legacy);
  assert.equal(headers.Authorization,"Bearer "+legacy);
});

test("failed tutor reply finalization marks the request failed and returns an actionable error", async t => {
  const userId = "11111111-1111-4111-8111-111111111111";
  const sessionId = "22222222-2222-4222-8222-222222222222";
  const requestId = "33333333-3333-4333-8333-333333333333";
  const calls = [];
  t.mock.method(globalThis,"fetch",async (url,options={}) => {
    const target = new URL(String(url));
    calls.push({path:target.pathname,method:options.method||"GET",headers:options.headers||{},body:options.body});
    if (target.pathname === "/auth/v1/user")
      return Response.json({id:userId,email_confirmed_at:"2026-01-01"});
    if (target.pathname.endsWith("/rpc/asikon_begin_ai_request"))
      return Response.json({status:"new"});
    if (target.pathname.endsWith("/asikon_conversation_sessions"))
      return Response.json([{topic_id:null}]);
    if (target.pathname.endsWith("/asikon_messages"))
      return Response.json([]);
    if (target.pathname.endsWith("/asikon_topics") || target.pathname.endsWith("/asikon_tasks"))
      return Response.json([]);
    if (target.pathname.endsWith("/rpc/asikon_finish_ai_request"))
      return Response.json({message:"unauthorized"},{status:401});
    if (target.pathname.endsWith("/rpc/asikon_fail_ai_request"))
      return Response.json(true);
    assert.fail("Unexpected request: "+target.href);
  });
  const response = await worker.fetch(new Request("https://asikon.test/api/ai-chat",{
    method:"POST",
    headers:{authorization:"Bearer student-session-token","Content-Type":"application/json"},
    body:JSON.stringify({session_id:sessionId,request_id:requestId,content:"Explain fractions."}),
  }),{
    ...publicEnv,
    ASIKON_FREE_AI_VERIFIED:"true",
    AI:{run:async()=>({response:"A tutor reply."})},
  });
  assert.equal(response.status,503);
  assert.deepEqual(await response.json(),{
    error:"The tutor could not save its reply — Retry",
    code:"reply-save-failed",
  });
  const finishes = calls.filter(call=>call.path.endsWith("/rpc/asikon_finish_ai_request"));
  const fail = calls.find(call=>call.path.endsWith("/rpc/asikon_fail_ai_request"));
  assert.equal(finishes.length,2,"the Worker retries finalization with p_success=false");
  assert.ok(fail,"the user-scoped fallback is attempted if finalization fails");
  assert.equal(finishes[0].headers.apikey,publicEnv.SUPABASE_PUBLISHABLE_KEY);
  assert.equal(finishes[0].headers.Authorization,"Bearer student-session-token");
  assert.equal(finishes[1].headers.apikey,publicEnv.SUPABASE_PUBLISHABLE_KEY);
  assert.equal(finishes[1].headers.Authorization,"Bearer student-session-token");
  assert.deepEqual(JSON.parse(finishes[1].body),{
    p_user:userId,
    p_request:requestId,
    p_reply:"The tutor could not save its reply.",
    p_success:false,
  });
  assert.equal(fail.headers.apikey,publicEnv.SUPABASE_PUBLISHABLE_KEY);
  assert.equal(fail.headers.Authorization,"Bearer student-session-token");
  assert.deepEqual(JSON.parse(fail.body),{p_request:requestId});
});


test("personal API credentials are decrypted server-side and used for real tutor replies", async t => {
  const userId="11111111-1111-4111-8111-111111111111";
  const sessionId="22222222-2222-4222-8222-222222222222";
  const requestId="33333333-3333-4333-8333-333333333333";
  const encryptionSecret="test-encryption-secret-at-least-32-characters";
  const apiKey="sk-user-private-test-key-123456";
  const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(encryptionSecret));
  const cryptoKey=await crypto.subtle.importKey("raw",digest,{name:"AES-GCM"},false,["encrypt"]);
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const ciphertext=await crypto.subtle.encrypt({name:"AES-GCM",iv},cryptoKey,new TextEncoder().encode(apiKey));
  const b64=value=>btoa(String.fromCharCode(...new Uint8Array(value)));
  let providerAuthorization="",savedReply="",providerBody;
  t.mock.method(globalThis,"fetch",async(url,options={})=>{
    const target=new URL(String(url));
    if(target.pathname==="/auth/v1/user") return Response.json({id:userId,email_confirmed_at:"2026-01-01"});
    if(target.pathname.endsWith("/rpc/asikon_get_ai_credential")) return Response.json({
      provider:"openai",model:"gpt-4o-mini",ciphertext:b64(ciphertext),iv:b64(iv)
    });
    if(target.pathname.endsWith("/rpc/asikon_begin_ai_request")) return Response.json({status:"new"});
    if(target.pathname.includes("/asikon_conversation_sessions")) return Response.json([{topic_id:null}]);
    if(target.pathname.includes("/asikon_messages")) return Response.json([{role:"user",content:"Help me understand fractions."}]);
    if(target.pathname.includes("/asikon_topics")||target.pathname.includes("/asikon_tasks")) return Response.json([]);
    if(target.hostname==="api.openai.com") {
      providerAuthorization=options.headers.Authorization;
      providerBody=JSON.parse(options.body);
      return Response.json({choices:[{message:{content:"A fraction represents equal parts of a whole. What does the denominator tell us?"}}]});
    }
    if(target.pathname.endsWith("/rpc/asikon_finish_ai_request")) {
      savedReply=JSON.parse(options.body).p_reply;
      return new Response(null,{status:204});
    }
    assert.fail("Unexpected request: "+target.href);
  });
  const response=await worker.fetch(new Request("https://asikon.test/api/ai-chat",{
    method:"POST",headers:{authorization:"Bearer learner-token","content-type":"application/json"},
    body:JSON.stringify({session_id:sessionId,request_id:requestId,content:"Help me understand fractions."})
  }),{...publicEnv,AI_KEY_ENCRYPTION_SECRET:encryptionSecret,ASIKON_FREE_AI_VERIFIED:"false"});
  assert.equal(response.status,200);
  assert.equal(providerAuthorization,"Bearer "+apiKey);
  assert.equal(providerBody.model,"gpt-4o-mini");
  assert.equal(savedReply,(await response.json()).reply);
  assert.match(savedReply,/denominator/);
  assert.equal(JSON.stringify(providerBody).includes(userId),false);
});
