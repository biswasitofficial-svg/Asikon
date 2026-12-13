import test from "node:test";
import assert from "node:assert/strict";
import {access,readFile} from "node:fs/promises";
import path from "node:path";
import {fileURLToPath} from "node:url";
import vm from "node:vm";
const root=path.dirname(fileURLToPath(import.meta.url)),docs=path.join(root,"../docs"),dist=path.join(docs,"dist");
const [landing,student,workerSource,manifestText,research,vercelText,cloudflareConfigText,cloudflareWorker]=await Promise.all([
 readFile(path.join(dist,"index.html"),"utf8"),readFile(path.join(dist,"student.html"),"utf8"),readFile(path.join(dist,"sw.js"),"utf8"),readFile(path.join(dist,"manifest.webmanifest"),"utf8"),
 readFile(path.join(dist,"research.html"),"utf8"),readFile(path.join(docs,"vercel.json"),"utf8"),readFile(path.join(docs,"wrangler.landing.jsonc"),"utf8"),readFile(path.join(docs,"worker.mjs"),"utf8")
]);
const manifest=JSON.parse(manifestText),vercel=JSON.parse(vercelText),cloudflareConfig=JSON.parse(cloudflareConfigText);
test("the original interactive landing page is served at root, with the app on its own route",()=>{
 assert.match(landing,/Academic risk prediction/);assert.match(landing,/id="how"/);assert.match(landing,/id="demo"/);
 assert.match(landing,/class="research-flow-stack rv"/);assert.match(landing,/id="next-study"/);
 assert.match(student,/id="app-root"/);assert.match(student,/type="module" src="\/phase1\.js\?v=[a-f0-9]{12}"/);assert.equal(manifest.start_url,"/student.html#home");
});
test("the restored interactive runtime and prototype images ship",async()=>{
 for(const file of ["about-static/support.js","about-static/vendor/react.js","about-static/vendor/react-dom.js","about-static/vendor/google-fonts/fonts.css","about-static/vendor/google-fonts/13.woff2","about-static/vendor/google-fonts/14.woff2","about-static/assets/check-in.webp","about-static/assets/learning.webp","about-static/assets/study-plan.webp"])await access(path.join(dist,file));
 assert.ok(landing.includes('src="/about-static/vendor/react.js"'));assert.ok(landing.includes('src="/about-static/vendor/react-dom.js"'));
 assert.ok(landing.includes('src="/about-static/support.js"'));assert.ok(landing.includes('src="/about-static/assets/check-in.webp"'));
});
test("there is one canonical landing URL and stable latest app/APK routes",()=>{
 assert.ok(vercel.redirects.some(r=>r.source==="/about"&&r.destination==="/"));assert.ok(vercel.redirects.some(r=>r.source==="/about.html"&&r.destination==="/"));
 assert.ok(vercel.rewrites.some(r=>r.source==="/student"&&r.destination==="/student.html"));assert.ok(vercel.rewrites.some(r=>r.source==="/download/android"&&r.destination==="/about-static/Asikon.apk"));
 assert.ok(landing.includes('href="/student"'));assert.ok(landing.includes('href="/download/android"'));
 assert.ok(vercel.headers.some(r=>r.source==="/download/android"&&r.headers.some(h=>h.key==="Cache-Control"&&h.value.includes("no-store"))));
 assert.ok(vercel.headers.some(r=>r.source==="/about-static/Asikon.apk"&&r.headers.some(h=>h.key==="Cache-Control"&&h.value.includes("no-store"))));
 assert.match(landing,/rel="canonical" href="https:\/\/asikon\.vercel\.app\/"/);
});
test("the student app uses current content-hashed stylesheets",()=>{
 assert.match(student,/rel="stylesheet" href="\/style\.css\?v=[a-f0-9]{12}"/);assert.match(student,/rel="stylesheet" href="\/phase1\.css\?v=[a-f0-9]{12}"/);
 assert.doesNotMatch(student,/media="print"|onload="this.media/);assert.match(research,/\.\/student\.html#home/);assert.doesNotMatch(research,/\.\/index\.html#/);
});
function loadWorker(hostname,fetchImpl=async()=>{throw new Error("offline");}){
 const listeners={},matched=[],self={location:new URL("https://"+hostname+"/sw.js"),addEventListener(t,h){listeners[t]=h;},skipWaiting:async()=>{},clients:{claim:async()=>{}}};
 const caches={open:async()=>({put:async()=>{}}),keys:async()=>[],delete:async()=>true,match:async k=>{matched.push(k);return new Response("cached:"+k,{status:200});}};
 vm.runInNewContext(workerSource,{self,caches,fetch:fetchImpl,URL,Promise,AbortController,clearTimeout,setTimeout,Response,Headers});return {handler:listeners.fetch,matched};
}
function nav(url){let responsePromise;return {event:{request:{method:"GET",url,mode:"navigate",headers:new Headers()},respondWith(v){responsePromise=v;}},get responsePromise(){return responsePromise;}};}
test("landing service worker leaves root and old about aliases to the canonical site",()=>{
 const sw=loadWorker("asikon.vercel.app");for(const p of ["/","/about","/about.html"]){const req=nav("https://asikon.vercel.app"+p);sw.handler(req.event);assert.equal(req.responsePromise,undefined,p);}
});
test("service worker bypasses APK downloads and release metadata",()=>{
 const sw=loadWorker("asikon.vercel.app");for(const p of ["/download/android","/about-static/Asikon.apk","/release.json"]){const req=nav("https://asikon.vercel.app"+p);sw.handler(req.event);assert.equal(req.responsePromise,undefined,p);}
});
test("student offline navigation uses the current content-hashed app shell",async()=>{
 const sw=loadWorker("asikon.vercel.app"),req=nav("https://asikon.vercel.app/student.html");sw.handler(req.event);assert.ok(req.responsePromise);
 const response=await req.responsePromise;assert.equal(await response.text(),"cached:/student.html");assert.deepEqual(sw.matched,["/student.html"]);
});
test("Cloudflare student app keeps its root app shell",async()=>{
 const sw=loadWorker("asikon.asikon.workers.dev"),req=nav("https://asikon.asikon.workers.dev/");sw.handler(req.event);assert.ok(req.responsePromise);
 const response=await req.responsePromise;assert.equal(await response.text(),"cached:./index.html");assert.deepEqual(sw.matched,["./index.html"]);
});
test("Cloudflare landing service worker preserves the landing page and student entry",async()=>{
 const sw=loadWorker("app.asikon.workers.dev"),root=nav("https://app.asikon.workers.dev/"),about=nav("https://app.asikon.workers.dev/about"),app=nav("https://app.asikon.workers.dev/student.html");
 sw.handler(root.event);assert.equal(root.responsePromise,undefined);sw.handler(about.event);assert.equal(about.responsePromise,undefined);sw.handler(app.event);assert.ok(app.responsePromise);
 const response=await app.responsePromise;assert.equal(await response.text(),"cached:/student.html");assert.deepEqual(sw.matched,["/student.html"]);
});
test("Cloudflare Worker routes the canonical landing, latest app and no-cache APK download",()=>{
 assert.match(cloudflareWorker,/new URL\("\/",request\.url\)/);assert.match(cloudflareWorker,/new URL\("\/student\.html",request\.url\)/);assert.match(cloudflareWorker,/new URL\("\/about-static\/Asikon\.apk",request\.url\)/);
 assert.match(cloudflareWorker,/Cache-Control.*no-store, max-age=0/);assert.match(cloudflareWorker,/https:\/\/asikon\.vercel\.app\//);
 assert.equal(cloudflareConfig.name,"app");assert.equal(cloudflareConfig.workers_dev,true);assert.equal(cloudflareConfig.assets.directory,"./dist");assert.equal(cloudflareConfig.vars.ASIKON_LANDING,"true");
});
