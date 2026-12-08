import { build } from "esbuild";
import { cp, mkdir, rm, writeFile } from "node:fs/promises";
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
const runtimeAssets = ["icons.css", "phosphor.woff2", "study.jpg", "home-outline.svg", "home-filled.svg", "learning-medal-outline.svg", "learning-medal-filled.svg", "profile.svg", "bell.svg", "like.svg", "library.svg"];

for (const file of runtimeFiles) {
  await cp(path.join(root, file), path.join(output, file));
}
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

await writeFile(
  path.join(output, "release.json"),
  JSON.stringify({
    version: "phase2-6",
    commit: process.env.VERCEL_GIT_COMMIT_SHA || "local",
  }),
);
