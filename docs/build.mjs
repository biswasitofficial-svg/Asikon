import { createHash } from "node:crypto";
import { build } from "esbuild";
import { cp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { APP_ORIGIN } from "./app-config.mjs";

const root = path.dirname(fileURLToPath(import.meta.url));
const output = path.join(root, "dist");
const isLanding = process.argv.includes("--landing");
await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });

const researchFiles = ["research.html","research.css","research.mjs","research-data.mjs","research-core.mjs","risk.mjs","learning.mjs","icon.svg"];
const appFiles = ["index.html","recover.html","bootstrap.js","style.css","phase1.css","sw.js","manifest.webmanifest",...researchFiles];
const appAssets = ["asikon-any-192.png","asikon-any-512.png","asikon-maskable-512.png","asikon-touch-180.png","lucide-LICENSE.txt","icons.css","phosphor.woff2","study.jpg","home-outline.svg","home-filled.svg","learning-medal-outline.svg","learning-medal-filled.svg","profile.svg","bell.svg","like.svg","library.svg","profile-instagram.svg","profile-tiktok.svg","profile-youtube.svg","profile-pinterest.svg"];
async function copyRootFiles(files) {
  for (const file of files) await cp(path.join(root,file),path.join(output,file));
}

if (isLanding) {
  await mkdir(path.join(output,"about-static"),{recursive:true});
  await cp(path.join(root,"about-static"),path.join(output,"about-static"),{recursive:true});
  await cp(path.join(root,"style.css"),path.join(output,"style.css"));
  await copyRootFiles(researchFiles);
  const landing=(await readFile(path.join(root,"about.html"),"utf8")).replaceAll("__ASIKON_APP_ORIGIN__",APP_ORIGIN);
  await writeFile(path.join(output,"index.html"),landing);
  const redirect=(await readFile(path.join(root,"app-redirect.html"),"utf8")).replaceAll("__ASIKON_APP_ORIGIN__",APP_ORIGIN);
  await writeFile(path.join(output,"app-redirect.html"),redirect);
  const researchPath=path.join(output,"research.html");
  const research=await readFile(researchPath,"utf8");
  await writeFile(researchPath,research.replaceAll("./index.html#",APP_ORIGIN+"/#"));
  // Replace the old Vercel app service worker: clear its app cache and unregister.
  await writeFile(path.join(output,"sw.js"),`self.addEventListener("install",event=>event.waitUntil(self.skipWaiting()));
self.addEventListener("activate",event=>event.waitUntil((async()=>{
 const keys=await caches.keys();
 await Promise.all(keys.filter(key=>key.startsWith("asikon-")).map(key=>caches.delete(key)));
 await self.clients.claim();
 await self.registration.unregister();
})()));
`);
} else {
  await mkdir(path.join(output,"assets"),{recursive:true});
  await copyRootFiles(appFiles);
  for (const file of appAssets) await cp(path.join(root,"assets",file),path.join(output,"assets",file));
  const manifestPath=path.join(output,"manifest.webmanifest");
  const manifest=JSON.parse(await readFile(manifestPath,"utf8"));
  manifest.start_url=APP_ORIGIN+"/#home";
  manifest.scope=APP_ORIGIN+"/";
  await writeFile(manifestPath,JSON.stringify(manifest,null,2)+"\n");
  await build({entryPoints:[path.join(root,"src/main.js")],outfile:path.join(output,"phase1.js"),bundle:true,format:"esm",target:["es2022"],minify:true});
  async function listFiles(directory,prefix="") {
    const entries=await readdir(directory,{withFileTypes:true}),files=[];
    for(const entry of entries) {
      const relative=path.posix.join(prefix,entry.name);
      if(entry.isDirectory()) files.push(...await listFiles(path.join(directory,entry.name),relative));
      else files.push(relative);
    }
    return files;
  }
  const hash=createHash("sha256");
  for(const file of (await listFiles(output)).sort()) hash.update(file).update("\0").update(await readFile(path.join(output, file))).update("\0");
  const buildId=hash.digest("hex").slice(0,12);
  for(const file of ["index.html","sw.js"]) {
    const fullPath=path.join(output,file),source=await readFile(fullPath,"utf8");
    if(!source.includes("__BUILD_ID__")) throw new Error(`Missing build ID placeholder in ${file}`);
    await writeFile(fullPath,source.replaceAll("__BUILD_ID__",buildId));
  }
  await writeFile(path.join(output,"release.json"),JSON.stringify({
    version:"phase2-12",build:buildId,commit:process.env.CF_PAGES_COMMIT_SHA||process.env.GITHUB_SHA||"local"
  }));
}
