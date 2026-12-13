import test from "node:test";
import assert from "node:assert/strict";
import worker from "../docs/worker.mjs";
import { readFile } from "node:fs/promises";

const wranglerConfig = JSON.parse(
  (await readFile(new URL("../docs/wrangler.jsonc", import.meta.url), "utf8")).replace(/^\s*\/\/.*$/gm, ""),
);
const landingWranglerConfig = JSON.parse(
  await readFile(new URL("../docs/wrangler.landing.jsonc", import.meta.url), "utf8"),
);

const deployWorkflow = await readFile(new URL("../.github/workflows/cloudflare-deploy.yml", import.meta.url), "utf8");

const publicEnv = {
  SUPABASE_URL: "https://asikon-test.supabase.co",
  SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test_key",
  SUPABASE_SERVICE_ROLE_KEY: "server-only-test-secret",
  OPENAI_API_KEY: "server-only-openai-test-secret",
  ASSETS: {
    fetch: async () => new Response("static app shell", { status: 200 }),
  },
};

test("declares Supabase connection values as Cloudflare Worker runtime variables", () => {
  assert.match(wranglerConfig.vars?.SUPABASE_URL || "", /^https:\/\/[a-z0-9-]+\.supabase\.co$/);
  assert.match(wranglerConfig.vars?.SUPABASE_PUBLISHABLE_KEY || "", /^sb_publishable_/);
  assert.equal("SUPABASE_SERVICE_ROLE_KEY" in (wranglerConfig.vars || {}), false);
  assert.equal("OPENAI_API_KEY" in (wranglerConfig.vars || {}), false);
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

test("the student Worker owns both custom domains while workers.dev remains enabled", () => {
  assert.equal(wranglerConfig.name, "asikon");
  assert.equal(wranglerConfig.workers_dev, true);
  assert.equal(wranglerConfig.vars.APP_DOMAIN_VERIFIED, "false");
  assert.ok(wranglerConfig.routes.some(route => route.pattern === "asikon.com" && route.custom_domain === true));
  assert.ok(wranglerConfig.routes.some(route => route.pattern === "www.asikon.com" && route.custom_domain === true));
  assert.equal(landingWranglerConfig.name, "app");
  assert.equal(landingWranglerConfig.vars?.ASIKON_LANDING, "true");
  assert.doesNotMatch(deployWorkflow, /wrangler\.landing\.jsonc|Cloudflare Landing Page/);
});

test("www requests redirect to the apex app origin, preserving path and query", async () => {
  const response = await worker.fetch(new Request("https://www.asikon.com/api/config?source=legacy"), publicEnv);
  assert.equal(response.status, 308);
  assert.equal(response.headers.get("location"), "https://asikon.com/api/config?source=legacy");
});

test("the old workers.dev app remains available until domain verification is enabled", async () => {
  const response = await worker.fetch(new Request("https://asikon.asikon.workers.dev/"), publicEnv);
  assert.equal(response.status, 200);
  assert.equal(await response.text(), "static app shell");
});

test("verified browser navigation from workers.dev redirects to the canonical app", async () => {
  const response = await worker.fetch(
    new Request("https://asikon.asikon.workers.dev/?next=chat", { headers: { Accept: "text/html" } }),
    { ...publicEnv, APP_DOMAIN_VERIFIED: "true" },
  );
  assert.equal(response.status, 302);
  assert.equal(response.headers.get("location"), "https://asikon.com/?next=chat");
});

test("installed Android WebViews stay on workers.dev after domain verification", async () => {
  const response = await worker.fetch(
    new Request("https://asikon.asikon.workers.dev/", {
      headers: {
        Accept: "text/html",
        "User-Agent": "Mozilla/5.0 (Linux; Android 13; Pixel 7; wv) AppleWebKit/537.36 Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36",
      },
    }),
    { ...publicEnv, APP_DOMAIN_VERIFIED: "true" },
  );
  assert.equal(response.status, 200);
  assert.equal(await response.text(), "static app shell");
});

test("legacy workers.dev API calls remain available after domain verification", async () => {
  const response = await worker.fetch(
    new Request("https://asikon.asikon.workers.dev/api/config", { headers: { Accept: "text/html" } }),
    { ...publicEnv, APP_DOMAIN_VERIFIED: "true" },
  );
  assert.equal(response.status, 200);
  assert.equal((await response.json()).configured, true);
});

test("existing student worker keeps its current /about redirect", async () => {
  const response = await worker.fetch(
    new Request("https://asikon.asikon.workers.dev/about"),
    publicEnv,
  );
  assert.equal(response.status, 302);
  assert.equal(response.headers.get("location"), "https://asikon.vercel.app/");
});


test("legacy APK download paths continue to the Vercel landing download endpoint", async () => {
  for (const pathname of ["/download/android", "/about-static/Asikon.apk"]) {
    const response = await worker.fetch(
      new Request("https://asikon.asikon.workers.dev" + pathname),
      publicEnv,
    );
    assert.equal(response.status, 302);
    assert.equal(response.headers.get("location"), "https://asikon.vercel.app/download/android");
  }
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
  assert.deepEqual(paths,["/auth/v1/user","/rest/v1/rpc/asikon_reserve_call_turn"]);
});
