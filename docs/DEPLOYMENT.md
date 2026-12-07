# Asikon web app deployment

## Vercel project configuration

The Vercel project root is `docs/` (not the repository root).

| Setting | Value |
|---|---|
| Root directory | `docs` |
| Install command | `npm ci` |
| Build command | `npm run build` |
| Output directory | `dist` |
| Runtime | Node.js 22 |

The build script recreates `dist/` from a strict allow-list and bundles `src/main.js` into `phase1.js`. It includes the student app shell, the separate research page and only the runtime assets those pages need. It excludes legacy prototypes, source modules, tests, raw data, research training code and local secrets. Vercel API functions are discovered from `docs/api/` and import server helpers from `docs/lib/`.

## Required environment variables

Set these in Vercel's encrypted project settings; never commit their values.

| Variable | Purpose |
|---|---|
| `SUPABASE_URL` | Existing shared Supabase project URL |
| `SUPABASE_PUBLISHABLE_KEY` | Browser-safe Supabase key |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only privileged operations |
| `OPENAI_API_KEY` | Server-only AI Tutor provider key |
| `OPENAI_MODEL` | Optional model override; default `gpt-4.1-mini` |

The API does not expose service-role or OpenAI credentials to browser code.

## Supabase Auth setup

1. Keep the shared project's existing Site URL.
2. Add `https://asikon.vercel.app/` and `https://asikon.vercel.app/#recovery` to allowed redirect destinations.
3. Add only the exact preview hostname used for a test deployment.
4. Configure a verified sender and SMTP provider.
5. Test confirmation and password-reset emails with real inboxes before inviting students.

The database migrations are in `../supabase/migrations/`. All app tables and RPCs are Asikon-prefixed so the app remains isolated from other applications sharing the Supabase project.

## Local validation

```bash
cd docs
npm ci
npm test
npm run build
```

For API-backed local development, configure the environment variables and run `vercel dev`. Serving `dist/` with Python's static HTTP server previews the shell only; it does not run serverless functions.

## Release checklist

- Review the GitHub pull request and require passing GitHub Actions checks.
- Confirm Vercel preview deployment uses the latest commit SHA.
- Register a real test account; verify email, sign-in, password reset and sign-out.
- Test the five navigation destinations, one Chat page with its modes, and Dashboard top tabs on a physical phone and desktop browser.
- Verify two-account data isolation, export/import and Asikon-only deletion.
- Verify AI unavailable/timeout behavior and confirm provider credentials remain server-side.
- Confirm service-worker updates replace the old cached shell and authenticated API traffic is not cached.
- Check email redirects, sender delivery, backups, privacy notice, consent, retention and incident response before production rollout.

A preview build marked READY is not by itself production approval. Do not enroll real students until the real-account, security, privacy and operational checks are complete.

## Separate research workspace

The research page is available at `/research.html`. It uses aggregate research evidence and a synthetic local profile; it is not connected to student account records. The private Android pilot is a separate application documented in `../pilot/README.md`.
