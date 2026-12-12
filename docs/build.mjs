import { createHash } from "node:crypto";
import { build } from "esbuild";
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const output = path.join(root, "dist");

// Start clean so deleted/renamed source files cannot survive in a stale bundle.
await rm(output, { recursive: true, force: true });
await mkdir(path.join(output, "assets"), { recursive: true });

// Explicit runtime allow-list: keep legacy prototypes, tests and source-only files
// out of the deployed bundle while preserving the separate research page.
const runtimeFiles = [
  "index.html",
  "recover.html",
  "bootstrap.js",
  "research.html",
  "about.html",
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

await build({
  entryPoints: [path.join(root, "src/main.js")],
  outfile: path.join(output, "phase1.js"),
  bundle: true,
  format: "esm",
  target: ["es2022"],
  minify: true,
});

// Derive the static app and service-worker cache keys from the actual bundle.
const bundle = await readFile(path.join(output, "phase1.js"));
const styles = await readFile(path.join(output, "phase1.css"));
const buildId = createHash("sha256").update(bundle).update(styles).digest("hex").slice(0, 12);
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
    version: "phase2-11",
    build: buildId,
    commit: process.env.CF_PAGES_COMMIT_SHA || process.env.GITHUB_SHA || "local",
  }),
);

// Vercel serves index.html before evaluating a root rewrite.
if (process.argv.includes("--landing")) {
  await cp(path.join(output, "index.html"), path.join(output, "student.html"));
  await cp(path.join(output, "about.html"), path.join(output, "index.html"));
}
