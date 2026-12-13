import { createHash } from "node:crypto";
import { build } from "esbuild";
import { cp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const output = path.join(root, "dist");
const isLanding = process.argv.includes("--landing");

// Start clean so deleted/renamed source files cannot survive in a stale bundle.
await rm(output, { recursive: true, force: true });
await mkdir(path.join(output, "assets"), { recursive: true });

// Explicit runtime allow-list: keep legacy prototypes, tests and source-only files
// out of the deployed bundle while preserving the separate research page.
const runtimeFiles = [
  "index.html",
  "recover.html",
  "research.html",
  "about.html",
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
const runtimeAssets = ["asikon-any-192.png", "asikon-any-512.png", "asikon-maskable-512.png", "asikon-touch-180.png", "lucide-LICENSE.txt", "icons.css", "phosphor.woff2", "study.jpg", "home-outline.svg", "home-filled.svg", "learning-medal-outline.svg", "learning-medal-filled.svg", "profile.svg", "bell.svg", "like.svg", "library.svg", "profile-instagram.svg", "profile-tiktok.svg", "profile-youtube.svg", "profile-pinterest.svg"];

for (const file of runtimeFiles) {
  await cp(path.join(root, file), path.join(output, file));
}
await cp(path.join(root, "about-static"), path.join(output, "about-static"), { recursive: true });
for (const file of runtimeAssets) {
  await cp(
    path.join(root, "assets", file),
    path.join(output, "assets", file),
  );
}

// The Vercel root is the public landing page; keep the student app on its own URL.
if (isLanding) {
  const manifestPath = path.join(output, "manifest.webmanifest");
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  manifest.start_url = "/student.html#home";
  manifest.scope = "/";
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + "\n");

  const researchPath = path.join(output, "research.html");
  const research = await readFile(researchPath, "utf8");
  await writeFile(researchPath, research.replaceAll("./index.html#", "./student.html#"));
}

await build({
  entryPoints: [path.join(root, "src/main.js")],
  outfile: path.join(output, "phase1.js"),
  bundle: true,
  format: "esm",
  target: ["es2022"],
  minify: true,
});

// Derive one cache version from every deployed file, including the landing page,
// its runtime dependencies, the manifest and the service-worker strategy itself.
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

for (const file of ["index.html", "sw.js"]) {
  const fullPath = path.join(output, file);
  const source = await readFile(fullPath, "utf8");
  if (!source.includes("__BUILD_ID__")) {
    throw new Error(`Missing build ID placeholder in ${file}`);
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

// Vercel serves index.html before evaluating a root rewrite.
if (isLanding) {
  await cp(path.join(output, "index.html"), path.join(output, "student.html"));
  await cp(path.join(output, "about.html"), path.join(output, "index.html"));
}
