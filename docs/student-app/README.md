# Asikon Student App source

This folder contains the production student application's browser source, Cloudflare Worker, API adapters, shared server helpers and app assets.

- `index.html`, `recover.html`, `bootstrap.js`, CSS and browser modules are the static app shell.
- `src/` contains the current app modules; `src/main.js` is the bundle entry.
- `worker.mjs` is the Cloudflare Worker entry configured by `../wrangler.jsonc`.
- `api/` and `lib/` preserve the legacy Vercel-compatible adapters; the production Cloudflare Worker does not call them.
- `assets/` contains the student app's runtime icons, fonts and research model assets.
- `student-app.js`, `student-core.mjs` and the related legacy CSS files retain the earlier local-preview implementation; they are not the production entry.

Run build and tests from the parent `docs/` directory. Generated output is written to `docs/dist/`.
