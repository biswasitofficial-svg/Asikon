import assert from "node:assert/strict";
import { access, readFile, readdir, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { APP_ORIGIN } from "./app-config.mjs";

const root = path.dirname(fileURLToPath(import.meta.url));
const dist = path.join(root, "dist");
const entry = await readFile(path.join(dist, "index.html"), "utf8");
const isLanding = entry.includes('id="how"') && entry.includes('id="demo"');

const appRequired = [
  "index.html","recover.html","bootstrap.js","research.html","research.css","research.mjs",
  "research-data.mjs","research-core.mjs","risk.mjs","learning.mjs","phase1.js",
  "style.css","phase1.css","sw.js","manifest.webmanifest","icon.svg","release.json",
  "assets/icons.css","assets/phosphor.woff2","assets/study.jpg","assets/home-outline.svg",
  "assets/home-filled.svg","assets/learning-medal-outline.svg","assets/learning-medal-filled.svg",
  "assets/profile.svg","assets/profile-instagram.svg","assets/profile-tiktok.svg",
  "assets/profile-youtube.svg","assets/profile-pinterest.svg","assets/bell.svg","assets/like.svg",
  "assets/library.svg",
];
const landingRequired = [
  "index.html","app-redirect.html","research.html","research.css","research.mjs",
  "research-data.mjs","research-core.mjs","risk.mjs","learning.mjs","style.css","icon.svg","sw.js",
  "about-static/support.js","about-static/vendor/react.js","about-static/vendor/react-dom.js",
  "about-static/vendor/google-fonts/13.woff2","about-static/vendor/google-fonts/14.woff2",
  "about-static/vendor/google-fonts/fonts.css","about-static/Asikon.apk",
  "about-static/assets/asikon-preview.jpg","about-static/assets/student-night-study.webp",
  "about-static/assets/bangladesh-classroom.webp","about-static/assets/student-study-phone.webp",
  "about-static/assets/check-in.webp","about-static/assets/learning.webp","about-static/assets/study-plan.webp",
];
const required = isLanding ? landingRequired : appRequired;
for (const file of required) {
  const fullPath = path.join(dist,file);
  await access(fullPath);
  const info = await stat(fullPath);
  assert.ok(info.isFile() && info.size>0,`Missing or empty build asset: ${file}`);
}
const forbidden=["src","api","lib","node_modules","tests",".env","package.json","build.mjs","verify-build.mjs"];
const topLevel=await readdir(dist);
for(const name of forbidden) assert.ok(!topLevel.includes(name),`Unexpected source/development content in dist/: ${name}`);
const hasFile=async file=>{try{await access(path.join(dist,file));return true;}catch{return false;}};

if(isLanding){
  assert.equal(await hasFile("student.html"),false,"Vercel must not publish a second student-app entry");
  assert.equal(await hasFile("phase1.js"),false,"Vercel landing output must not bundle the student app");
  assert.equal(await hasFile("manifest.webmanifest"),false,"Vercel landing output must not publish the student PWA manifest");
  assert.ok(entry.includes('rel="canonical" href="https://asikon.vercel.app/"'));
  assert.ok(entry.includes(`href="${APP_ORIGIN}/"`),"landing app links must use the canonical app origin");
  assert.ok(!entry.includes("__ASIKON_APP_ORIGIN__"),"landing origin placeholder must be replaced");
  const redirect=await readFile(path.join(dist,"app-redirect.html"),"utf8");
  assert.ok(redirect.includes(APP_ORIGIN),"legacy /student paths must redirect to the canonical app");
  assert.ok(!redirect.includes("__ASIKON_APP_ORIGIN__"));
  const research=await readFile(path.join(dist,"research.html"),"utf8");
  assert.ok(research.includes(APP_ORIGIN+"/#home"));
  assert.ok(!/href="\.\/index\.html#/.test(research));
  const cleanupWorker=await readFile(path.join(dist,"sw.js"),"utf8");
  assert.ok(cleanupWorker.includes("self.registration.unregister()"));
  assert.ok(cleanupWorker.includes('key.startsWith("asikon-")'));
}else{
  const manifest=JSON.parse(await readFile(path.join(dist,"manifest.webmanifest"),"utf8"));
  assert.ok(entry.includes('id="app-root"'),"Cloudflare root must be the student application");
  assert.equal(manifest.start_url,APP_ORIGIN+"/#home");
  assert.equal(manifest.scope,APP_ORIGIN+"/");
  const bundle=entry.match(/\/phase1\.js\?v=([a-f0-9]{12})/);
  assert.ok(bundle,"app entry must include a content-derived bundle version");
  assert.match(entry,/\/bootstrap\.js\?v=4/);
  const buildId=bundle[1];
  assert.ok(entry.includes(`/style.css?v=${buildId}`));
  assert.ok(entry.includes(`/phase1.css?v=${buildId}`));
  assert.ok(!/media="print"|onload="this.media/.test(entry));
  const worker=await readFile(path.join(dist,"sw.js"),"utf8");
  assert.ok(worker.includes(`asikon-shell-${buildId}`));
  assert.ok(worker.includes(`phase1.js?v=${buildId}`));
  assert.ok(worker.includes(`style.css?v=${buildId}`));
  assert.ok(worker.includes(`phase1.css?v=${buildId}`));
  assert.ok(worker.includes('const APP_ENTRY = "./index.html";'));
  assert.ok(!worker.includes("IS_VERCEL_LANDING"));
  assert.ok(!entry.includes("__BUILD_ID__")&&!worker.includes("__BUILD_ID__"));
}
const research=await readFile(path.join(dist,"research.html"),"utf8");
assert.match(research,/\.\/research\.mjs/);
assert.match(await readFile(path.join(dist,"icon.svg"),"utf8"),/<svg/);
console.log(`Production output verified (${isLanding?"Vercel landing":"Cloudflare student app"}): ${required.length} required files present; unrelated source and development files excluded.`);
