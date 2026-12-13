import test from "node:test";
import assert from "node:assert/strict";
import worker from "../docs/worker.mjs";
import { readFile } from "node:fs/promises";

const wranglerConfig = JSON.parse(
  await readFile(new URL("../docs/wrangler.jsonc", import.meta.url), "utf8"),
);
const landingWranglerConfig = JSON.parse(
  await readFile(new URL("../docs/wrangler.landing.jsonc", import.meta.url), "utf8"),
);

const publicEnv = {
  SUPABASE_URL: "https://asikon-test.supabase.co",
  SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test_key",
  SUPABASE_SERVICE_ROLE_KEY: "server-only-test-secret",
  GEMINI_API_KEY: "server-only-gemini-test-secret",
  ASSETS: {
    fetch: async () => new Response("static app shell", { status: 200 }),
  },
};

test("declares Supabase connection values as Cloudflare Worker runtime variables", () => {
  assert.match(wranglerConfig.vars?.SUPABASE_URL || "", /^https:\/\/[a-z0-9-]+\.supabase\.co$/);
  assert.match(wranglerConfig.vars?.SUPABASE_PUBLISHABLE_KEY || "", /^sb_publishable_/);
  assert.equal("SUPABASE_SERVICE_ROLE_KEY" in (wranglerConfig.vars || {}), false);
  assert.equal("OPENAI_API_KEY" in (wranglerConfig.vars || {}), false);
  assert.equal(wranglerConfig.ai?.binding, undefined);
  assert.equal(wranglerConfig.vars?.GEMINI_MODEL, "gemini-3.8-flash");
  assert.equal(wranglerConfig.vars?.GROQ_MODEL, "openai/gpt-oss-20b");
  assert.equal("GEMINI_API_KEY" in (wranglerConfig.vars || {}), false);
  assert.equal("GROQ_API_KEY" in (wranglerConfig.vars || {}), false);
  assert.equal(wranglerConfig.vars?.AI_DAILY_CHAT_LIMIT, "20");
  assert.equal(wranglerConfig.vars?.AI_DAILY_VOICE_MINUTES, "15");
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
  assert.equal(JSON.stringify(body).includes(publicEnv.GEMINI_API_KEY), false);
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

test("enforces methods for API endpoints", async () => {
  const response = await worker.fetch(
    new Request("https://asikon.test/api/student"),
    publicEnv,
  );
  assert.equal(response.status, 405);
  assert.deepEqual(await response.json(), { error: "Method not allowed." });
});

test("daily study call reserves one 15-minute local-speech session without a paid voice provider", async t => {
  const urls=[];
  t.mock.method(globalThis,"fetch",async (url,options={})=>{
    const value=String(url);urls.push(value);
    if(value.endsWith("/auth/v1/user")) return Response.json({id:"11111111-1111-4111-8111-111111111111",email_confirmed_at:"2026-01-01"});
    if(value.includes("/asikon_conversation_sessions")) return Response.json([{id:"33333333-3333-4333-8333-333333333333",mode:"tutor",topic_id:null}]);
    if(value.includes("/rpc/asikon_reserve_voice")) return Response.json({created:true,session:{id:"22222222-2222-4222-8222-222222222222",status:"connecting",ends_at:new Date(Date.now()+900000).toISOString()}});
    if(value.includes("/rpc/asikon_reserve_ai_usage")) return Response.json({allowed:true,chat_count:0,voice_seconds:900});
    if(options.method==="PATCH") return Response.json([]);
    return Response.json([]);
  });
  const response=await worker.fetch(new Request("https://app.example/api/voice-session",{
    method:"POST",headers:{Authorization:"Bearer example","Content-Type":"application/json"},
    body:JSON.stringify({action:"start",consent:true,request_id:"44444444-4444-4444-8444-444444444444",conversation_session_id:"33333333-3333-4333-8333-333333333333"})
  }),publicEnv);
  const body=await response.json();
  assert.equal(response.status,200);
  assert.equal(body.voice_session_id,"22222222-2222-4222-8222-222222222222");
  assert.equal(body.max_seconds,900);
  assert.equal(body.ai_available,true);
  assert.ok(urls.some(url=>url.includes("/rpc/asikon_reserve_ai_usage")));
  assert.ok(urls.every(url=>!url.includes("api.openai.com")));
});

test("defines a public app.asikon.workers.dev landing worker without replacing the student worker", () => {
  assert.equal(wranglerConfig.name, "asikon");
  assert.equal(landingWranglerConfig.name, "app");
  assert.equal(landingWranglerConfig.workers_dev, true);
  assert.equal(landingWranglerConfig.assets?.directory, "./dist");
  assert.equal(landingWranglerConfig.vars?.ASIKON_LANDING, "true");
  assert.equal(landingWranglerConfig.vars?.SUPABASE_URL, wranglerConfig.vars?.SUPABASE_URL);
  assert.equal(landingWranglerConfig.vars?.SUPABASE_PUBLISHABLE_KEY, wranglerConfig.vars?.SUPABASE_PUBLISHABLE_KEY);
});

test("app.asikon.workers.dev sends /about aliases back to its own charcoal landing page", async () => {
  const response = await worker.fetch(
    new Request("https://app.asikon.workers.dev/about"),
    { ...publicEnv, ASIKON_LANDING: "true" },
  );
  assert.equal(response.status, 302);
  assert.equal(response.headers.get("location"), "https://app.asikon.workers.dev/");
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
