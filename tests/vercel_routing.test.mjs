import test from "node:test";
import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const root = path.dirname(fileURLToPath(import.meta.url));
const docs = path.join(root, "../docs");
const dist = path.join(docs, "dist");
const [landing, student, workerSource, manifestText, about, research, vercelText, cloudflareLandingConfigText] = await Promise.all([
  readFile(path.join(dist, "index.html"), "utf8"),
  readFile(path.join(dist, "student.html"), "utf8"),
  readFile(path.join(dist, "sw.js"), "utf8"),
  readFile(path.join(dist, "manifest.webmanifest"), "utf8"),
  readFile(path.join(docs, "about.html"), "utf8"),
  readFile(path.join(dist, "research.html"), "utf8"),
  readFile(path.join(docs, "vercel.json"), "utf8"),
  readFile(path.join(docs, "wrangler.landing.jsonc"), "utf8"),
]);
const manifest = JSON.parse(manifestText);
const vercel = JSON.parse(vercelText);
const cloudflareLandingConfig = JSON.parse(cloudflareLandingConfigText);

test("Vercel keeps the public landing page and student app on separate entry URLs", () => {
  assert.match(landing, /Asikon research landing page/);
  assert.match(student, /id="app-root"/);
  assert.match(student, /type="module" src="\/phase1\.js\?v=[a-f0-9]{12}"/);
  assert.equal(manifest.start_url, "/student.html#home");
});

test("student app stylesheets load as normal stylesheets, not print-to-screen JavaScript swaps", () => {
  assert.match(student, /rel="stylesheet" href="\/style\.css\?v=[a-f0-9]{12}"/);
  assert.match(student, /rel="stylesheet" href="\/phase1\.css\?v=[a-f0-9]{12}"/);
  assert.doesNotMatch(student, /media="print"|onload="this.media/);
});

test("landing page runtime dependencies are shipped with the Vercel build", async () => {
  for (const file of [
    "about-static/vendor/react.js",
    "about-static/vendor/react-dom.js",
    "about-static/vendor/google-fonts/fonts.css",
    "about-static/support.js",
  ]) {
    await access(path.join(dist, file));
  }
  assert.match(landing, /about-static\/vendor\/react\.js/);
  assert.match(landing, /about-static\/vendor\/react-dom\.js/);
  assert.match(landing, /about-static\/support\.js/);
});

test("landing page app links and research navigation point to the Vercel student entry", () => {
  assert.ok(about.includes('href="/student.html"'));
  assert.ok(!about.includes("asikon.asikon.workers.dev"));
  assert.match(landing, /href="\/student\.html"/);
  assert.match(research, /\.\/student\.html#home/);
  assert.doesNotMatch(research, /\.\/index\.html#/);
  assert.ok(vercel.rewrites.some(route => route.source === "/student" && route.destination === "/student.html"));
  assert.ok(vercel.rewrites.some(route => route.source === "/student/:path*" && route.destination === "/student.html"));
});

function loadWorker(hostname, fetchImpl = async () => { throw new Error("offline"); }) {
  const listeners = {};
  const matched = [];
  const self = {
    location: new URL("https://" + hostname + "/sw.js"),
    addEventListener(type, handler) { listeners[type] = handler; },
    skipWaiting: async () => {},
    clients: { claim: async () => {} },
  };
  const caches = {
    open: async () => ({ put: async () => {} }),
    keys: async () => [],
    delete: async () => true,
    match: async key => {
      matched.push(key);
      return new Response("cached:" + key, { status: 200 });
    },
  };
  vm.runInNewContext(workerSource, {
    self, caches, fetch: fetchImpl, URL, Promise, AbortController,
    clearTimeout, setTimeout, Response, Headers,
  });
  return { handler: listeners.fetch, matched };
}

function navigationEvent(url) {
  let responsePromise;
  return {
    event: {
      request: { method: "GET", url, mode: "navigate", headers: new Headers() },
      respondWith(value) { responsePromise = value; },
    },
    get responsePromise() { return responsePromise; },
  };
}

test("Vercel service worker never substitutes the cached student app for the public landing page", () => {
  const worker = loadWorker("asikon.vercel.app");
  const rootRequest = navigationEvent("https://asikon.vercel.app/");
  worker.handler(rootRequest.event);
  assert.equal(rootRequest.responsePromise, undefined);
  const aboutRequest = navigationEvent("https://asikon.vercel.app/about");
  worker.handler(aboutRequest.event);
  assert.equal(aboutRequest.responsePromise, undefined);
});

test("Vercel offline navigation falls back to the student app, not the landing page", async () => {
  const worker = loadWorker("asikon.vercel.app");
  const request = navigationEvent("https://asikon.vercel.app/student.html");
  worker.handler(request.event);
  assert.ok(request.responsePromise);
  const response = await request.responsePromise;
  assert.equal(await response.text(), "cached:/student.html");
  assert.deepEqual(worker.matched, ["/student.html"]);
});

test("Cloudflare keeps the student app at its root URL", async () => {
  const worker = loadWorker("asikon.asikon.workers.dev");
  const request = navigationEvent("https://asikon.asikon.workers.dev/");
  worker.handler(request.event);
  assert.ok(request.responsePromise);
  const response = await request.responsePromise;
  assert.equal(await response.text(), "cached:./index.html");
  assert.deepEqual(worker.matched, ["./index.html"]);
});

test("Cloudflare landing worker has a separate public worker.dev entry", () => {
  assert.equal(cloudflareLandingConfig.name, "asikon-landing");
  assert.equal(cloudflareLandingConfig.workers_dev, true);
  assert.equal(cloudflareLandingConfig.assets.directory, "./dist");
  assert.equal(cloudflareLandingConfig.vars.ASIKON_LANDING, "true");
});

test("Cloudflare landing service worker preserves the landing page and app entry separately", async () => {
  const worker = loadWorker("asikon-landing.asikon.workers.dev");
  const rootRequest = navigationEvent("https://asikon-landing.asikon.workers.dev/");
  worker.handler(rootRequest.event);
  assert.equal(rootRequest.responsePromise, undefined);
  const aboutRequest = navigationEvent("https://asikon-landing.asikon.workers.dev/about");
  worker.handler(aboutRequest.event);
  assert.equal(aboutRequest.responsePromise, undefined);
  const appRequest = navigationEvent("https://asikon-landing.asikon.workers.dev/student.html");
  worker.handler(appRequest.event);
  assert.ok(appRequest.responsePromise);
  const response = await appRequest.responsePromise;
  assert.equal(await response.text(), "cached:/student.html");
  assert.deepEqual(worker.matched, ["/student.html"]);
});
