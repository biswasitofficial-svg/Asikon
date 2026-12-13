# Asikon web application — Cloudflare Worker project root

This directory is the **Cloudflare Workers project root** for the production student app at `https://asikon.com/`. The production Worker serves the built static app and authenticated API endpoints; it does not depend on Vercel at runtime. Vercel uses the same project root only to build the temporary landing page at `https://asikon.vercel.app/`.

## Active student application

The entry page is `index.html`. Its source is maintained in `src/` and bundled by `build.mjs` into `dist/phase1.js`.

The five navigation destinations are Home, Learning, Chat, Dashboard and Profile. There is one Chat route: Daily Check-in and AI Tutor are modes within it. Dashboard contains Overview, Planning and Progress tabs.

## Runtime architecture

- `worker.mjs`: Cloudflare Worker entry point for `/api/config`, `/api/student`, `/api/ai-chat` and `/api/voice-session`.
- `wrangler.jsonc`: binds `dist/` as static assets and sends `/api/*` requests through the Worker.
- `src/main.js`, `src/core.js`, `src/cloud.js`: student app source and Supabase client.
- `build.mjs`: creates the production browser bundle and static asset directory.
- `../supabase/migrations/`: Asikon-prefixed tables, policies and RPCs.
- `research.html`, `research.mjs`, `research-*.mjs`, `risk.mjs`, `learning.mjs`: separate research workspace.

The legacy `api/` and `lib/` files are deprecated Vercel handlers retained temporarily for compatibility review; the production Cloudflare Worker does not invoke them. See [architecture](ARCHITECTURE.md) for retirement gates. The Research Workspace uses a synthetic browser-local profile and aggregate benchmark evidence. It is not the authenticated student record store.

## Build, test and deploy

Use Node.js 22:

```bash
npm ci
npm test
npm run build
npm run verify:build
npx --yes wrangler@4.17.1 deploy
```

The build recreates `dist/` from a strict allow-list and bundles `src/main.js` into `dist/phase1.js`. Wrangler deploys that directory using the asset binding in `wrangler.jsonc`; the Worker handles API requests before static asset routing.

## Cloudflare runtime variables and secrets

The two public Supabase connection values are already declared in `wrangler.jsonc` under `vars`, so a Wrangler deployment receives them automatically:

- `SUPABASE_URL` — public project URL.
- `SUPABASE_PUBLISHABLE_KEY` — browser-safe Asikon publishable key (or `SUPABASE_ANON_KEY` as a fallback).

Only configure the following under **Workers & Pages → asikon → Settings → Variables and Secrets** as runtime values; do not put them only in the separate Build variables and secrets section:

- `SUPABASE_SERVICE_ROLE_KEY` — secret; server-side only.
- `OPENAI_API_KEY` — secret; server-side only.
- `OPENAI_MODEL` — optional variable; defaults to `gpt-4.1-mini`.

Never commit service-role or OpenAI secret values or expose them to browser code. The Worker config endpoint must return `configured: true` after deployment, without returning either secret.

## Supabase Auth setup

Add `https://asikon.com/` and `https://asikon.com/#recovery` to Supabase Auth's allowed redirect destinations. Keep old workers.dev and Vercel URLs until the domain migration is verified. Keep the existing project Site URL unchanged unless there is a separate, deliberate domain migration. Test confirmation and password-reset emails before inviting students.

All app tables and RPCs are Asikon-prefixed so the app remains isolated from other applications sharing the Supabase project.

## Release safety

- Confirm the Cloudflare deployment uses the latest production branch commit.
- Check `/api/config` returns `configured: true` without exposing server secrets.
- Test email confirmation, sign-in, password reset and sign-out with a test account.
- Test Home, Learning, Chat, Dashboard and Profile on a phone and desktop browser.
- Verify two-account data isolation, export/import and Asikon-only deletion.
- Verify AI unavailable/timeout behavior and confirm provider credentials remain server-side.
- Confirm service-worker updates replace the old cached shell and authenticated API traffic is not cached.
- Keep the Vercel landing deployment available; it is not an app rollback host. The old workers.dev app origin remains available for already-installed APKs until their compatibility window has been reviewed.

Do not enroll real students until account isolation, security, privacy, consent, retention and operational checks are complete.

## Separate research workspace

The research page is available at `/research.html`. It uses aggregate research evidence and a synthetic local profile; it is not connected to student account records. The private Android pilot is a separate application documented in `../pilot/README.md`.
