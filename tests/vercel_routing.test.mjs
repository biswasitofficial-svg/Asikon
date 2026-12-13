import test from "node:test";
import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { APP_ORIGIN } from "../docs/app-config.mjs";

const root = path.dirname(fileURLToPath(import.meta.url));
const docs = path.join(root, "../docs");
const dist = path.join(docs, "dist");
const [landing, redirect, cleanupWorker, research, vercelText, cloudflareConfigText, workflow] = await Promise.all([
  readFile(path.join(dist, "index.html"), "utf8"),
  readFile(path.join(dist, "app-redirect.html"), "utf8"),
  readFile(path.join(dist, "sw.js"), "utf8"),
  readFile(path.join(dist, "research.html"), "utf8"),
  readFile(path.join(docs, "vercel.json"), "utf8"),
  readFile(path.join(docs, "wrangler.jsonc"), "utf8"),
  readFile(path.join(root, "../.github/workflows/cloudflare-deploy.yml"), "utf8"),
]);
const vercel = JSON.parse(vercelText);
const cloudflareConfig = JSON.parse(cloudflareConfigText.replace(/^\s*\/\/.*$/gm, ""));

test("Vercel publishes the bilingual landing page, not a duplicate student app", async () => {
  assert.match(landing, /Academic risk prediction/);
  assert.match(landing, /id="how"/);
  assert.match(landing, /id="demo"/);
  assert.match(landing, /class="research-flow-stack rv"/);
  assert.match(landing, /id="next-study"/);
  assert.ok(landing.includes('href="' + APP_ORIGIN + '/"'));
  assert.doesNotMatch(landing, /href="\/student"/);
  assert.doesNotMatch(landing, /__ASIKON_APP_ORIGIN__/);
  assert.doesNotMatch(landing, /id="app-root"|phase1\.js/);
  assert.equal(await exists(path.join(dist, "student.html")), false);
  assert.equal(await exists(path.join(dist, "manifest.webmanifest")), false);
  assert.match(landing, /rel="canonical" href="https:\/\/asikon\.vercel\.app\/"/);
});

test("the original interactive landing runtime and prototype assets ship", async () => {
  for (const file of [
    "about-static/support.js", "about-static/vendor/react.js", "about-static/vendor/react-dom.js",
    "about-static/vendor/google-fonts/fonts.css", "about-static/vendor/google-fonts/13.woff2",
    "about-static/vendor/google-fonts/14.woff2", "about-static/assets/check-in.webp",
    "about-static/assets/learning.webp", "about-static/assets/study-plan.webp",
  ]) await access(path.join(dist, file));
  assert.ok(landing.includes('src="/about-static/vendor/react.js"'));
  assert.ok(landing.includes('src="/about-static/vendor/react-dom.js"'));
  assert.ok(landing.includes('src="/about-static/support.js"'));
  assert.ok(landing.includes('src="/about-static/assets/check-in.webp"'));
});

test("legacy Vercel student paths redirect through the shared app-origin config", () => {
  assert.ok(vercel.redirects.some(r => r.source === "/about" && r.destination === "/"));
  assert.ok(vercel.redirects.some(r => r.source === "/about.html" && r.destination === "/"));
  assert.ok(vercel.rewrites.some(r => r.source === "/student" && r.destination === "/app-redirect.html"));
  assert.ok(vercel.rewrites.some(r => r.source === "/student/:path*" && r.destination === "/app-redirect.html"));
  assert.ok(vercel.rewrites.some(r => r.source === "/student.html" && r.destination === "/app-redirect.html"));
  assert.ok(redirect.includes(APP_ORIGIN));
  assert.ok(!redirect.includes("__ASIKON_APP_ORIGIN__"));
  assert.ok(vercel.rewrites.some(r => r.source === "/download/android" && r.destination === "/about-static/Asikon.apk"));
  assert.ok(vercel.headers.some(r => r.source === "/download/android" && r.headers.some(h => h.key === "Cache-Control" && h.value.includes("no-store"))));
  assert.ok(vercel.headers.some(r => r.source === "/about-static/Asikon.apk" && r.headers.some(h => h.key === "Cache-Control" && h.value.includes("no-store"))));
});

test("landing research links open the canonical student app", () => {
  assert.ok(research.includes(APP_ORIGIN + "/#home"));
  assert.doesNotMatch(research, /\.\/index\.html#/);
});

test("the landing service worker clears the old app cache and unregisters itself", () => {
  assert.match(cleanupWorker, /self\.registration\.unregister\(\)/);
  assert.match(cleanupWorker, /key\.startsWith\("asikon-"\)/);
  assert.doesNotMatch(cleanupWorker, /student\.html|phase1\.js/);
});

test("Cloudflare deploys only the student Worker with both custom domains", () => {
  assert.equal(cloudflareConfig.name, "asikon");
  assert.equal(cloudflareConfig.workers_dev, true);
  assert.equal(cloudflareConfig.assets.directory, "./dist");
  assert.ok(cloudflareConfig.routes.some(route => route.pattern === "asikon.com" && route.custom_domain === true));
  assert.ok(cloudflareConfig.routes.some(route => route.pattern === "www.asikon.com" && route.custom_domain === true));
  assert.match(workflow, /wrangler\.jsonc/);
  assert.doesNotMatch(workflow, /wrangler\.landing\.jsonc|Cloudflare Landing Page|app\.asikon\.workers\.dev/);
});

async function exists(file) {
  try { await access(file); return true; } catch { return false; }
}
