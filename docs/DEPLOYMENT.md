# Asikon deployment

## Primary hosting: Cloudflare Workers

Asikon is deployed as one Cloudflare Worker with static assets. The browser-facing application is built into `docs/dist/`; `docs/worker.js` serves the API routes and delegates ordinary files to the Cloudflare `ASSETS` binding. The API implementation uses the Workers Fetch runtime and does not depend on Vercel Functions, Node.js server processes, or Vercel environment variables.

### Cloudflare Workers Builds settings

Connect the existing `biswasitofficial-svg/Asikon` repository to the existing Worker named `asikon`. Keep the production branch as `main` and configure:

| Setting | Value |
|---|---|
| Root directory | `docs` |
| Build command | `npm ci && npm run build` |
| Deploy command | `npx --yes wrangler@4.171.1 deploy` |
| Preview command | `npx --yes wrangler@4.171.1 preview` |
| Production branch | `main` |

The committed `wrangler.jsonc` defines the existing Worker name, the `worker.js` entry point, the `dist/` asset directory, SPA fallback, and Worker-first routing only for `/api/*`. Static files are served directly by Cloudflare's asset network; only API requests need to execute the Worker script.

### Preview builds

Enable Builds for Preview branches and set the Preview command to `npx --yes wrangler@4.171.1 preview`. Preview builds use Preview runtime settings, not Production runtime settings. Configure the required Supabase and OpenAI variables/secrets separately for both environments before testing authenticated features.

### Runtime variables and secrets

Add these under the Worker-level **Settings → Variables and Secrets** section. Do not add them under the Build configuration's **Build variables and secrets** section: build-time values are not automatically available to the deployed Worker.

| Name | Cloudflare type | Purpose |
|---|---|---|
| `SUPABASE_URL` | Variable | Existing Supabase project URL |
| `SUPABASE_PUBLISHABLE_KEY` | Variable | Browser-safe Supabase publishable key returned by `/api/config` |
| `OPENAI_MODEL` | Variable (optional) | Responses model; defaults to `gpt-4.1-mini` |
| `OPENAI_REALTIME_MODEL` | Variable (optional) | Realtime model; defaults to `gpt-realtime` |
| `SUPABASE_SERVICE_ROLE_KEY` | Secret | Server-only Supabase privileged operations |
| `OPENAI_API_KEY` | Secret | Server-only OpenAI requests |

Never commit secret values, put them in `wrangler.jsonc`, or expose the service-role key in browser code. The public Supabase publishable key is intentionally returned by `/api/config`; the service-role key and OpenAI key are never returned to the client.

### API routes

- `GET /api/config` — browser-safe Supabase configuration.
- `POST|DELETE /api/student` — authenticated daily-plan, check-in completion, and Asikon-only learning-data deletion.
- `GET|POST /api/ai-chat` — authenticated AI readiness and Responses API tutoring.
- `GET|POST|PATCH /api/voice-session` — authenticated voice-session reservation, OpenAI Realtime connection, ownership checks, and student-approved summaries.

The Worker reuses the existing Supabase project, tables, RLS policies, and RPCs. No database migration is required for the hosting move. Student endpoints validate the Supabase access token against Auth; privileged credentials remain server-side.

### Local verification

```bash
cd docs
npm ci
npm run build
npm run verify:build
npm run test:cloudflare
```

Before production use, verify the real Worker deployment, `/api/config`, email sign-in, password recovery, account isolation, daily plan, check-in saving, AI Tutor, voice consent/session lifecycle, and service-worker refresh on a physical phone and desktop browser. A successful static asset upload alone is not proof that the API is operational.

## Optional legacy fallback: Vercel

The existing Vercel project can remain available as a rollback target while Cloudflare is validated. Its legacy project root is `docs/`, with `npm ci`, `npm run build`, output directory `dist`, and the existing Vercel API handlers under `docs/api/`. The Cloudflare Worker does not call Vercel or depend on Vercel's API runtime. Do not delete the Vercel project until the Cloudflare production checks have passed and the owner explicitly approves retirement.
