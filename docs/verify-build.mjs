import assert from "node:assert/strict";
import { access, readFile, readdir, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const dist = path.join(root, "dist");
const landingRoot = path.join(root, "landing-page");
const baseRequired = [
  "index.html", "recover.html", "bootstrap.js", "research.html",
  "phase1.js", "style.css", "phase1.css", "research.css", "research.mjs",
  "research-data.mjs", "research-core.mjs", "risk.mjs", "learning.mjs",
  "sw.js", "manifest.webmanifest", "icon.svg", "about-static/Asikon.apk",
  "assets/asikon-header.png", "assets/icons.css", "assets/phosphor.woff2", "assets/study.jpg",
  "assets/home-outline.svg", "assets/home-filled.svg",
  "assets/learning-medal-outline.svg", "assets/learning-medal-filled.svg",
  "assets/profile.svg", "assets/profile-instagram.svg", "assets/profile-tiktok.svg",
  "assets/profile-youtube.svg", "assets/profile-pinterest.svg",
  "assets/bell.svg", "assets/like.svg", "assets/library.svg", "assets/voice-test-bn.mp3", "assets/voice-preview-meenu.mp3", "assets/voice-preview-nila.mp3",
];

let hasStudentEntry = false;
try { await access(path.join(dist, "student.html")); hasStudentEntry = true; } catch {}

const landingRequired = [
  "about-static/support.js", "about-static/vendor/react.js",
  "about-static/vendor/react-dom.js", "about-static/vendor/google-fonts/13.woff2",
  "about-static/vendor/google-fonts/14.woff2", "about-static/vendor/google-fonts/fonts.css",
  "about-static/assets/asikon-preview.jpg", "about-static/assets/check-in.webp",
  "about-static/assets/learning.webp", "about-static/assets/study-plan.webp",
  "about-static/assets/student-night-study.webp",
  "about-static/assets/bangladesh-classroom.webp",
  "about-static/assets/student-study-phone.webp",
];
const required = [...baseRequired, ...(hasStudentEntry ? landingRequired : [])];

for (const file of required) {
  const fullPath = path.join(dist, file);
  await access(fullPath);
  const info = await stat(fullPath);
  assert.ok(info.isFile() && info.size > 0, `Missing or empty build asset: ${file}`);
}

const forbidden = ["src", "api", "lib", "node_modules", "tests", ".env", "package.json", "build.mjs", "verify-build.mjs"];
const topLevel = await readdir(dist);
for (const name of forbidden) assert.ok(!topLevel.includes(name), `Unexpected source/development content in dist/: ${name}`);
assert.equal(topLevel.includes("about.html"), false, "legacy landing filename must not ship");

const appHtml = await readFile(path.join(dist, hasStudentEntry ? "student.html" : "index.html"), "utf8");
const landingHtml = hasStudentEntry ? await readFile(path.join(dist, "project.html"), "utf8") : "";
const research = await readFile(path.join(dist, "research.html"), "utf8");
const manifest = JSON.parse(await readFile(path.join(dist, "manifest.webmanifest"), "utf8"));
const appBundle = appHtml.match(/\/phase1\.js\?v=([a-f0-9]{12})/);
assert.ok(appBundle, "app entry must include a content-derived bundle version");
assert.match(appHtml, /\/bootstrap\.js\?v=4/);
const buildId = appBundle[1];
assert.ok(appHtml.includes(`/style.css?v=${buildId}`), "base stylesheet URL must use the current content hash");
assert.ok(appHtml.includes(`/phase1.css?v=${buildId}`), "app stylesheet URL must use the current content hash");
assert.ok(!/media="print"|onload="this.media/.test(appHtml), "app stylesheets must not depend on an onload JavaScript handler");

const worker = await readFile(path.join(dist, "sw.js"), "utf8");
assert.ok(worker.includes(`asikon-shell-${buildId}`), "service-worker cache must match the deployed asset build");
assert.ok(worker.includes(`phase1.js?v=${buildId}`), "service worker must pre-cache the exact current app bundle");
assert.ok(worker.includes(`style.css?v=${buildId}`), "service worker must pre-cache the exact base stylesheet");
assert.ok(worker.includes(`phase1.css?v=${buildId}`), "service worker must pre-cache the exact current stylesheet");
assert.ok(worker.includes('self.location.hostname.endsWith(".vercel.app")'), "service worker must identify Vercel landing deployments");
assert.ok(worker.includes('self.location.hostname === "app.asikon.workers.dev"'), "service worker must identify the legacy Cloudflare landing host");
assert.ok(worker.includes("const IS_LANDING_DEPLOYMENT = IS_VERCEL_LANDING || IS_CLOUDFLARE_LANDING;"), "service worker must share landing navigation rules across hosts");
assert.ok(worker.includes('const APP_ENTRY = IS_LANDING_DEPLOYMENT ? "/student.html" : "./index.html";'), "service worker must use the correct offline app entry");
assert.ok(worker.includes('"/download/android", "/about-static/Asikon.apk", "/release.json"'), "service worker must bypass APK and release pointers");

if (hasStudentEntry) {
  const hub = await readFile(path.join(dist,"index.html"),"utf8");
  assert.match(hub,/id="research-data"/);
  assert.match(hub,/role="tablist"/);
  await access(path.join(dist,"research-data","snapshot.json"));
  assert.equal(landingHtml, await readFile(path.join(landingRoot, "index.html"), "utf8"));
  for (const asset of ["assets/check-in.webp", "assets/study-plan.webp", "assets/learning.webp"]) {
    assert.ok(landingHtml.includes("/about-static/" + asset));
    await access(path.join(dist, "about-static", asset));
  }
  assert.ok(landingHtml.includes('src="/about-static/vendor/react.js"'));
  assert.ok(landingHtml.includes('src="/about-static/vendor/react-dom.js"'));
  assert.ok(landingHtml.includes('src="/about-static/support.js"'));
  assert.ok(landingHtml.includes("data-dc-script"));
  assert.ok(landingHtml.includes('id="how"'));
  assert.ok(landingHtml.includes('id="demo"'));
  assert.ok(landingHtml.includes('id="next-study"'));
  assert.ok(landingHtml.includes('class="hero-authors strip"'));
  assert.ok(landingHtml.includes('class="research-flow-stack rv"'));
  assert.ok(landingHtml.includes('href="/student"'));
  assert.ok(landingHtml.includes('href="/download/android"'));
  assert.equal(manifest.start_url, "/student.html#home");
  assert.match(research, /\.\/student\.html#home/);
  assert.doesNotMatch(research, /\.\/index\.html#/);
  assert.ok(worker.includes('"/student.html"'), "Landing offline shell must point to the student app");
} else {
  assert.equal(topLevel.includes("student.html"), false, "Cloudflare app build must not include the landing bundle");
  assert.equal(manifest.start_url, "./index.html#home");
  assert.match(research, /\.\/index\.html#home/);
  assert.equal((await readdir(path.join(dist, "about-static"))).some(name => name !== "Asikon.apk"), false,
    "Cloudflare app build must not include landing-page assets");
}

assert.ok(!appHtml.includes("__BUILD_ID__") && !worker.includes("__BUILD_ID__"), "build placeholders must be replaced before deployment");
assert.ok(!landingHtml.includes("__BUILD_ID__"), "landing page must not contain build placeholders");
assert.ok(!JSON.stringify(manifest).includes("__BUILD_ID__"), "manifest must not contain build placeholders");

const headerLogo = await readFile(path.join(dist, "assets/asikon-header.png"));
assert.equal(headerLogo[25], 6, "The app header mark must ship as an RGBA PNG");
const homeOutline = await readFile(path.join(dist, "assets/home-outline.svg"), "utf8");
const homeFilled = await readFile(path.join(dist, "assets/home-filled.svg"), "utf8");
assert.match(homeOutline, /stroke=/);
assert.match(homeFilled, /fill=/);
const learningMedalOutline = await readFile(path.join(dist, "assets/learning-medal-outline.svg"), "utf8");
const learningMedalFilled = await readFile(path.join(dist, "assets/learning-medal-filled.svg"), "utf8");
const profileIcon = await readFile(path.join(dist, "assets/profile.svg"), "utf8");
const bellIcon = await readFile(path.join(dist, "assets/bell.svg"), "utf8");
const likeIcon = await readFile(path.join(dist, "assets/like.svg"), "utf8");
assert.match(learningMedalOutline, /stroke=/);
assert.match(learningMedalFilled, /fill=/);
assert.match(learningMedalFilled, /14\.0733/);
assert.doesNotMatch(learningMedalFilled, /14n0733/);
assert.match(profileIcon, /<svg/);
assert.match(bellIcon, /<svg/);
assert.match(likeIcon, /<svg/);
assert.match(research, /\.\/research\.mjs/);
console.log(`Production output verified: ${required.length} required files present; source, secrets and development files excluded.`);
