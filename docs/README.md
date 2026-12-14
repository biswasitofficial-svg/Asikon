# Asikon web project

This directory contains the build/test tooling and two deliberately separate web products.

## Folder boundaries

- `student-app/` — the production Asikon student application, its browser source, Cloudflare Worker, API adapters, shared server helpers and app assets.
- `landing-page/` — the independent public landing-page source and its static assets. It remains a Vercel-only deployment.
- `dist/` — generated build output; never edit or commit it.
- `build.mjs`, `verify-build.mjs`, `package.json` and `package-lock.json` — shared build and test tooling kept at this project root.
- `../supabase/migrations/` — Asikon-prefixed database schema, policies and RPCs.

## Student application

The Cloudflare production Worker is configured by `wrangler.jsonc`; its entry point is `student-app/worker.mjs`. The root `index.html` source is `student-app/index.html`, and its browser bundle is built from `student-app/src/main.js`.

The five navigation destinations are Home, Learning, Chat, Dashboard and Profile. Daily Check-in and AI Tutor are modes inside Chat. Dashboard contains Overview, Planning and Progress tabs.

The Worker serves the built static app and authenticated `/api/*` routes. Free voice calls use Android device speech plus the Worker Gemini → Groq → verified Workers AI cascade; no paid realtime voice provider is required. It does not depend on Vercel at runtime. Vercel requires API entry files at the project-root `api/` path, so `api/` contains three tiny compatibility shims that delegate to the implementation in `student-app/api/`. Shared server helpers live in `student-app/lib/`. Cloudflare production does not invoke the Vercel shims.

## Landing page

The separate source is `landing-page/index.html` and `landing-page/about-static/`. It is not part of the Cloudflare student-app build. Vercel's project root remains this `docs/` directory; `vercel.json` selects the optional landing build with `npm run build -- --landing`. That build includes the student app at `/student.html` so existing sign-in and recovery links continue to work.

The Cloudflare GitHub Actions workflow deploys only the student app Worker. It does not publish or update a Cloudflare landing-page Worker.

## Build, test and deploy

Use Node.js 22:

```bash
npm ci
npm test
npm run build
npm run verify:build
npx --yes wrangler@4.173.0 deploy --config wrangler.jsonc
```

For the independent Vercel landing deployment:

```bash
npm run build -- --landing
npm run verify:build
```

The build recreates `dist/` from an explicit runtime allow-list. The default build excludes landing-page HTML and media (apart from the stable APK download asset). The `--landing` build combines the landing source with the student app under `/student.html`.

## Cloudflare runtime variables and secrets

The public Supabase connection values are declared in `wrangler.jsonc` under `vars`:

- `SUPABASE_URL` — public project URL.
- `SUPABASE_PUBLISHABLE_KEY` — browser-safe Asikon publishable key.

Only configure the following as Worker runtime values under **Workers & Pages → asikon → Settings → Variables and Secrets**:

- `SUPABASE_SERVICE_ROLE_KEY` — Secret; server-side only.
- `FREE_LLM_PROVIDER` — optional variable; defaults to the existing Workers AI mode.
- `ASIKON_FREE_AI_VERIFIED` — set to `true` only after verifying the Workers AI free-tier allowance and student disclosure.
- `GEMINI_API_KEY` and `GROQ_API_KEY` — optional Worker Secrets for the Gemini → Groq → Workers AI mode.

Never commit service-role, Gemini or Groq secrets or expose them to browser code. The Worker config endpoint must return `configured: true` without returning server secrets.

## Supabase Auth setup and release safety

Add the deployed Cloudflare hostname and its password-recovery URL to Supabase Auth's allowed redirect destinations. Keep the existing project Site URL unchanged unless there is a separate, deliberate domain migration.

Before real student rollout, verify email confirmation, sign-in, password reset, sign-out, two-account data isolation, export/import, Asikon-only deletion, AI unavailable/timeout behavior and service-worker updates on real mobile and desktop browsers. A successful build or HTTP 200 does not prove those physical/runtime checks.

Do not enroll real students until account isolation, security, privacy, consent, retention and operational checks are complete.

## Separate research workspace

The research page is available at `/research.html`. It uses aggregate research evidence and a synthetic local profile; it is not connected to student account records. The private Android pilot is a separate application documented in `../pilot/README.md`.
