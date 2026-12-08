# Asikon web application — project root

This directory is the **Vercel project root**. Keep the Vercel project root set to `docs`; changing it affects the static build and the serverless API routes.

## Active student application

The entry page is `index.html`. Its source is maintained in `src/` and bundled by `build.mjs` into `dist/phase1.js`.

The five navigation destinations are Home, Learning, Chat, Dashboard and Profile. There is one Chat route: Daily Check-in and AI Tutor are modes within it. Dashboard contains Overview, Planning and Progress tabs.

## Runtime architecture

- `src/main.js`, `src/core.js`, `src/cloud.js`: student app source and Supabase client.
- `api/config.js`, `api/student.js`, `api/ai-chat.js`: Vercel serverless endpoints.
- `lib/cloud.cjs`: server-side authentication, Supabase request and error helpers.
- `../supabase/migrations/`: Asikon-prefixed tables, policies and RPCs.
- `index.html`, `style.css`, `phase1.css`, `sw.js`, `manifest.webmanifest`: installed web app shell.
- `research.html`, `research.mjs`, `research-*.mjs`, `risk.mjs`, `learning.mjs`: separate research workspace.

The Research Workspace uses a synthetic browser-local profile and aggregate benchmark evidence. It is not the authenticated student record store.

## Build and test

Use Node.js 22:

```bash
npm ci
npm test
npm run build
npm run verify:build
```

The build removes the previous `dist/` directory and copies only the runtime files required by the student app and research page. It deliberately excludes source modules, old prototype scripts, test files, raw datasets, model training files, credentials and documentation. Vercel discovers API functions from `api/` and bundles their imports from `lib/`.

For a cloud-backed local run, configure the Vercel environment variables and use:

```bash
vercel dev
```

A static server pointed at `dist/` can preview the browser shell but cannot execute the API functions.

## Environment variables

Configure these in Vercel; never commit their values:

- `SUPABASE_URL`
- `SUPABASE_PUBLISHABLE_KEY` (or the supported `SUPABASE_ANON_KEY` fallback)
- `SUPABASE_SERVICE_ROLE_KEY` — server only
- `OPENAI_API_KEY` — server only, optional until AI tutoring is enabled
- `OPENAI_MODEL` — optional model override

## Source hygiene

Legacy prototype files remain in the repository for historical reference while the active build uses an explicit allow-list. Do not reintroduce legacy app scripts into `index.html` or the production bundle. Update the build allow-list only when a file is actually required by a live page.

See [Phase 1](PHASE1.md), [Student App](STUDENT_APP.md), [Deployment](DEPLOYMENT.md) and [Research Workspace](RESEARCH_WORKSPACE.md).
