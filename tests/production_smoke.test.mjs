import test from "node:test";
import assert from "node:assert/strict";
import { verifyDeployment } from "../docs/production-smoke.mjs";

const commit = "1234567890abcdef1234567890abcdef12345678";
const release = {
  version: "phase2-12",
  build: "abcdef123456",
  commit,
};
const html = '<!doctype html><html><body><div id="app-root"></div><script type="module" src="/phase1.js?v=abcdef123456"></script></body></html>';
const config = {
  supabaseUrl: "https://example-project.supabase.co",
  supabaseKey: "sb_publishable_test_key_for_smoke",
  configured: true,
};

function json(body) {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}
function text(body, contentType) {
  return new Response(body, {
    status: 200,
    headers: { "content-type": contentType },
  });
}
function mockFetch({ releases = [release], page = html, publicConfig = config, bundle = "x".repeat(2000) } = {}) {
  const calls = [];
  const fetchImpl = async (input) => {
    const url = new URL(input);
    calls.push(url.pathname);
    if (url.pathname === "/release.json") return json(releases.shift() || release);
    if (url.pathname === "/") return text(page, "text/html; charset=utf-8");
    if (url.pathname === "/api/config") return json(publicConfig);
    if (url.pathname === "/phase1.js") return text(bundle, "text/javascript");
    return new Response("Not found", { status: 404 });
  };
  return { fetchImpl, calls };
}

test("production smoke accepts the expected release and verifies the app, bundle and public config", async () => {
  const mock = mockFetch();
  const result = await verifyDeployment({
    baseUrl: "https://asikon.test/",
    expectedCommit: commit,
    fetchImpl: mock.fetchImpl,
    attempts: 1,
    sleep: async () => {},
  });
  assert.equal(result.commit, commit);
  assert.equal(result.build, release.build);
  assert.deepEqual(mock.calls, ["/release.json", "/", "/phase1.js", "/api/config"]);
});

test("production smoke retries while the previous release is still being served", async () => {
  const mock = mockFetch({
    releases: [{ ...release, commit: "old-commit" }, release],
  });
  const result = await verifyDeployment({
    baseUrl: "https://asikon.test/",
    expectedCommit: commit,
    fetchImpl: mock.fetchImpl,
    attempts: 2,
    sleep: async () => {},
  });
  assert.equal(result.commit, commit);
  assert.equal(mock.calls.filter((path) => path === "/release.json").length, 2);
});

test("production smoke rejects an unconfigured Supabase API", async () => {
  const mock = mockFetch({ publicConfig: { configured: false } });
  await assert.rejects(
    verifyDeployment({
      baseUrl: "https://asikon.test/",
      expectedCommit: commit,
      fetchImpl: mock.fetchImpl,
      attempts: 1,
      sleep: async () => {},
    }),
    /Supabase is not configured/,
  );
});

test("production smoke rejects server-side secret fields in the public config", async () => {
  const mock = mockFetch({
    publicConfig: { ...config, service_role_key: "must-never-be-public" },
  });
  await assert.rejects(
    verifyDeployment({
      baseUrl: "https://asikon.test/",
      expectedCommit: commit,
      fetchImpl: mock.fetchImpl,
      attempts: 1,
      sleep: async () => {},
    }),
    /must not expose server-side secret fields/,
  );
});

test("production smoke rejects an HTML shell without the app mount or bundle", async () => {
  const mock = mockFetch({ page: "<html><body>empty</body></html>" });
  await assert.rejects(
    verifyDeployment({
      baseUrl: "https://asikon.test/",
      expectedCommit: commit,
      fetchImpl: mock.fetchImpl,
      attempts: 1,
      sleep: async () => {},
    }),
    /app root element is missing/,
  );
});

test("production smoke requires an HTTPS production URL and a commit identity", async () => {
  await assert.rejects(
    verifyDeployment({ baseUrl: "http://asikon.test/", expectedCommit: commit }),
    /must use HTTPS/,
  );
  await assert.rejects(
    verifyDeployment({ baseUrl: "https://asikon.test/" }),
    /GITHUB_SHA is required/,
  );
});
