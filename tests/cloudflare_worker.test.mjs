import test from "node:test";
import assert from "node:assert/strict";
import worker from "../docs/worker.js";

const userId = "11111111-1111-4111-8111-111111111111";
const baseEnv = {
  SUPABASE_URL: "https://db.example.test",
  SUPABASE_PUBLISHABLE_KEY: "sb_publishable_public-test",
  SUPABASE_SERVICE_ROLE_KEY: "sb_secret_server-only-test",
  OPENAI_API_KEY: "sk-server-only-test",
  ASSETS: { fetch: async () => new Response("static asset") },
};
const request = (path, options = {}) => new Request("https://asikon.test" + path, {
  method: options.method || "GET",
  headers: {
    ...(options.token ? { Authorization: "Bearer " + options.token } : {}),
    ...(options.body ? { "Content-Type": "application/json" } : {}),
  },
  ...(options.body ? { body: JSON.stringify(options.body) } : {}),
});

test("static assets are delegated to Cloudflare's ASSETS binding", async () => {
  const response = await worker.fetch(request("/"), baseEnv);
  assert.equal(response.status, 200);
  assert.equal(await response.text(), "static asset");
});

test("config returns only the browser-safe Supabase publishable key", async () => {
  const response = await worker.fetch(request("/api/config"), baseEnv);
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.configured, true);
  assert.equal(body.supabaseKey, baseEnv.SUPABASE_PUBLISHABLE_KEY);
  assert.equal(JSON.stringify(body).includes(baseEnv.SUPABASE_SERVICE_ROLE_KEY), false);
  assert.equal(response.headers.get("cache-control"), "no-store, max-age=0");
});

test("config gracefully reports missing public settings", async () => {
  const response = await worker.fetch(request("/api/config"), { ASSETS: baseEnv.ASSETS });
  assert.deepEqual(await response.json(), { configured: false });
});

test("unknown API paths return JSON 404 and unsupported methods return 405", async () => {
  const unknown = await worker.fetch(request("/api/not-real"), baseEnv);
  assert.equal(unknown.status, 404);
  assert.deepEqual(await unknown.json(), { error: "API route not found." });
  const method = await worker.fetch(request("/api/config", { method: "POST" }), baseEnv);
  assert.equal(method.status, 405);
});

test("student endpoints reject missing authentication", async () => {
  const response = await worker.fetch(request("/api/student", { method: "POST", body: { action: "daily-plan" } }), baseEnv);
  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { error: "Please sign in." });
});

test("daily plan forwards the signed-in user's token to the existing Supabase RPC", async (t) => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, options = {}) => {
    calls.push({ url: String(url), options });
    if (String(url).endsWith("/auth/v1/user")) return Response.json({ id: userId, email_confirmed_at: "2026-01-01T00:00:00Z" });
    if (String(url).includes("/rpc/asikon_generate_daily_plan")) return Response.json([{ id: "task-1" }]);
    throw new Error("Unexpected fetch: " + url);
  };
  t.after(() => { globalThis.fetch = originalFetch; });
  const response = await worker.fetch(request("/api/student", { method: "POST", token: "student-token", body: { action: "daily-plan" } }), baseEnv);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { tasks: [{ id: "task-1" }] });
  const rpc = calls.find(call => call.url.includes("/rpc/asikon_generate_daily_plan"));
  assert.equal(rpc.options.headers.Authorization, "Bearer student-token");
  assert.equal(rpc.options.headers.apikey, baseEnv.SUPABASE_PUBLISHABLE_KEY);
});

test("AI status route authenticates and never returns provider secrets", async (t) => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async url => {
    if (String(url).endsWith("/auth/v1/user")) return Response.json({ id: userId, email_confirmed_at: "2026-01-01T00:00:00Z" });
    throw new Error("Unexpected fetch: " + url);
  };
  t.after(() => { globalThis.fetch = originalFetch; });
  const response = await worker.fetch(request("/api/ai-chat", { token: "student-token" }), baseEnv);
  assert.deepEqual(await response.json(), { configured: true });
});

test("voice status route authenticates and preserves the 15-minute session limit", async (t) => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async url => {
    if (String(url).endsWith("/auth/v1/user")) return Response.json({ id: userId, email_confirmed_at: "2026-01-01T00:00:00Z" });
    throw new Error("Unexpected fetch: " + url);
  };
  t.after(() => { globalThis.fetch = originalFetch; });
  const response = await worker.fetch(request("/api/voice-session", { token: "student-token" }), baseEnv);
  assert.deepEqual(await response.json(), { configured: true, max_seconds: 900 });
});

test("voice endpoint rejects unconsented SDP before reserving a session", async (t) => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url) => {
    calls.push(String(url));
    if (String(url).endsWith("/auth/v1/user")) return Response.json({ id: userId, email_confirmed_at: "2026-01-01T00:00:00Z" });
    throw new Error("Unexpected fetch: " + url);
  };
  t.after(() => { globalThis.fetch = originalFetch; });
  const response = await worker.fetch(request("/api/voice-session", {
    method: "POST", token: "student-token", body: { sdp: "v=0\r\noffer" },
  }), baseEnv);
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { error: "Accept voice processing and provide a valid audio connection." });
  assert.equal(calls.some(url => url.includes("asikon_reserve_voice")), false);
});

test("unconfirmed Supabase accounts are not authenticated", async (t) => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => Response.json({ id: userId });
  t.after(() => { globalThis.fetch = originalFetch; });
  const response = await worker.fetch(request("/api/student", {
    method: "POST", token: "student-token", body: { action: "daily-plan" },
  }), baseEnv);
  assert.equal(response.status, 401);
});