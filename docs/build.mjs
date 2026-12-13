import QRCode from "qrcode";
import { appOrigin, customDomainsEnabled, customLandingOrigin, landingOrigin, legacyLandingOrigin, workersLandingOrigin } from "./domains.mjs";
import { createHash } from "node:crypto";
import { build } from "esbuild";
import { cp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.join(root, "student-app");
const landingRoot = path.join(root, "landing-page");
const output = path.join(root, "dist");
const isLanding = process.argv.includes("--landing");

// Always build from the isolated student-app source tree.
await rm(output, { recursive: true, force: true });
await mkdir(path.join(output, "assets"), { recursive: true });

const runtimeFiles = [
  "index.html",
  "recover.html",
  "research.html",
  "bootstrap.js",
  "style.css",
  "phase1.css",
  "research.css",
  "research.mjs",
  "research-data.mjs",
  "research-core.mjs",
  "risk.mjs",
  "learning.mjs",
  "sw.js",
  "manifest.webmanifest",
  "icon.svg",
];
const runtimeAssets = [
  "asikon-any-192.png", "asikon-any-512.png", "asikon-maskable-512.png",
  "asikon-touch-180.png", "lucide-LICENSE.txt", "icons.css", "phosphor.woff2",
  "study.jpg", "home-outline.svg", "home-filled.svg",
  "learning-medal-outline.svg", "learning-medal-filled.svg", "profile.svg",
  "bell.svg", "like.svg", "library.svg", "profile-instagram.svg",
  "profile-tiktok.svg", "profile-youtube.svg", "profile-pinterest.svg",
];

for (const file of runtimeFiles) {
  await cp(path.join(appRoot, file), path.join(output, file));
}
for (const file of runtimeAssets) {
  await cp(path.join(appRoot, "assets", file), path.join(output, "assets", file));
}

// The app's stable APK route remains available without shipping landing-page assets.
await mkdir(path.join(output, "about-static"), { recursive: true });
await cp(
  path.join(landingRoot, "about-static", "Asikon.apk"),
  path.join(output, "about-static", "Asikon.apk"),
);

// Vercel's optional landing build combines the independent landing source with
// the same student-app bundle, exposing the app at /student.html.
if (isLanding) {
  await cp(path.join(output, "index.html"), path.join(output, "student.html"));
  const landing = await readFile(path.join(landingRoot, "index.html"), "utf8");
  await writeFile(path.join(output, "index.html"), landing
    .replaceAll("__LANDING_ORIGIN__", landingOrigin)
    .replaceAll("__LEGACY_LANDING_ORIGIN__", legacyLandingOrigin)
    .replaceAll("__WORKERS_LANDING_HOST__", new URL(workersLandingOrigin).hostname)
    .replaceAll("__CUSTOM_DOMAINS_ENABLED__", String(customDomainsEnabled))
    .replaceAll('href="/student"', 'href="' + (customDomainsEnabled ? appOrigin + "/" : "/student") + '"'));

  await cp(
    path.join(landingRoot, "about-static"),
    path.join(output, "about-static"),
    { recursive: true },
  );

  const qr = await QRCode.toString(landingOrigin + "/download/android", { type: "svg" });
  await writeFile(path.join(output, "about-static/assets/download-qr.svg"), qr);

  const manifestPath = path.join(output, "manifest.webmanifest");
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  manifest.start_url = "/student.html#home";
  manifest.scope = "/";
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + "\n");

  const researchPath = path.join(output, "research.html");
  const research = await readFile(researchPath, "utf8");
  await writeFile(researchPath, research.replaceAll("./index.html#", "./student.html#"));
}

// Keep PWA start URLs origin-relative so installed apps keep their identity.
const serviceWorkerPath = path.join(output, "sw.js");
const serviceWorker = await readFile(serviceWorkerPath, "utf8");
await writeFile(serviceWorkerPath, serviceWorker
  .replaceAll("__WORKERS_LANDING_HOST__", new URL(workersLandingOrigin).hostname)
  .replaceAll("__CUSTOM_LANDING_HOST__", new URL(customLandingOrigin).hostname));

await build({
  entryPoints: [path.join(appRoot, "src/main.js")],
  outfile: path.join(output, "phase1.js"),
  bundle: true,
  format: "esm",
  target: ["es2022"],
  minify: true,
});

async function listFiles(directory, prefix = "") {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const relative = path.posix.join(prefix, entry.name);
    if (entry.isDirectory()) {
      files.push(...await listFiles(path.join(directory, entry.name), relative));
    } else {
      files.push(relative);
    }
  }
  return files;
}

const hash = createHash("sha256");
for (const file of (await listFiles(output)).sort()) {
  hash.update(file).update("\0").update(await readFile(path.join(output, file))).update("\0");
}
const buildId = hash.digest("hex").slice(0, 12);

for (const file of ["index.html", "sw.js", ...(isLanding ? ["student.html"] : [])]) {
  const fullPath = path.join(output, file);
  const source = await readFile(fullPath, "utf8");
  if (file !== "index.html" || !isLanding) {
    if (!source.includes("__BUILD_ID__")) {
      throw new Error(`Missing build ID placeholder in ${file}`);
    }
  }
  await writeFile(fullPath, source.replaceAll("__BUILD_ID__", buildId));
}

await writeFile(
  path.join(output, "release.json"),
  JSON.stringify({
    version: "phase2-12",
    build: buildId,
    commit: process.env.CF_PAGES_COMMIT_SHA || process.env.GITHUB_SHA || "local",
  }),
);
