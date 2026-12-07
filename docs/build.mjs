import { build } from "esbuild";
import { cp, mkdir, readdir, writeFile } from "node:fs/promises";
import path from "node:path";

const root = path.dirname(new URL(import.meta.url).pathname);
const output = path.join(root, "dist");
await mkdir(output, { recursive: true });
for (const entry of await readdir(root, { withFileTypes: true })) {
  if (
    entry.name === "assets" ||
    (/\.(html|css|mjs|js|svg|webmanifest)$/.test(entry.name) &&
      !["build.mjs"].includes(entry.name))
  ) {
    await cp(path.join(root, entry.name), path.join(output, entry.name), {
      recursive: true,
    });
  }
}
await build({
  entryPoints: [path.join(root, "src/main.js")],
  outfile: path.join(output, "phase1.js"),
  bundle: true,
  format: "esm",
  target: ["es2022"],
  minify: false,
});
await writeFile(
  path.join(output, "release.json"),
  JSON.stringify({
    version: "phase1-1",
    commit: process.env.VERCEL_GIT_COMMIT_SHA || "local",
  }),
);
