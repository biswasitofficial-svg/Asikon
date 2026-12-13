# Asikon Cloudflare deployment

## Production architecture

The Cloudflare Worker project root is `docs/`. The Worker serves the student app and its authenticated `/api/*` endpoints on `https://asikon.com/`; `www.asikon.com` redirects to the apex. The Vercel project is only the temporary public landing page at `https://asikon.vercel.app/`.

| Setting | Value |
|---|---|
| Production branch | `main` |
| Root directory | `docs` |
| Build command | `npm ci && npm run build` |
| Deploy command (production only) | `npx --yes wrangler@4.171.1 deploy` |
| Preview command (non-production branches) | `npx --yes wrangler@4.171.1 preview` |

`wrangler.jsonc` is the deployment source of truth. It points Wrangler at `worker.mjs`, binds the generated `dist/` directory as static assets, and declares custom-domain routes for the student app. The `/api/*` paths run through the Worker first. Do not deploy the source directory as the static asset directory: `phase1.js` is generated inside `dist/`, not committed beside `index.html`.

The Vercel project remains rooted at `docs/` but uses `npm run build -- --landing`. That build contains the public landing page and research workspace, not a second copy of the student app. Legacy `/student` and `/student.html` paths redirect to the canonical app domain.

## Domain setup (manual)

Complete these steps yourself before enabling the custom-domain rollout:

1. Add `asikon.com` as a zone in the correct Cloudflare account.
2. At the domain registrar, replace the current nameservers with the exact Cloudflare nameservers assigned to the zone. Do not guess nameservers.
3. Wait until Cloudflare reports the zone as **Active** and the DNS/SSL status is ready. Only then deploy the Worker with the custom-domain routes in `wrangler.jsonc`.
4. In Supabase → Authentication → URL Configuration, add these allowed redirect URLs:
   - `https://asikon.com/`
   - `https://asikon.com/#recovery`
   Keep the existing `workers.dev` and Vercel redirect URLs; do not remove old entries during this migration.
5. In GitHub → repository Settings → Secrets and variables → Actions, add the repository secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. Never put their values in the repository or development log.
6. After `https://asikon.com/`, `/api/config`, authentication and the recovery flow have been verified, change `APP_DOMAIN_VERIFIED` from `false` to `true` in `wrangler.jsonc` and deploy the Worker. This enables browser redirects from the old `asikon.asikon.workers.dev` hostname. Android WebView traffic and API requests remain on that hostname so already-installed APKs keep their original same-origin bridge.

Do not change the shared Supabase project's Site URL as part of this step. Keep old redirect destinations until the custom domain and account journey have been physically verified.

## Safe branch Preview update

- Keep `main` as the production branch. Do not change the production branch or run `wrangler deploy` for a feature branch.
- Enable Preview Builds under **Workers & Pages → asikon → Settings → Build → Branch control**.
- Root directory: `docs`; build command: `npm ci && npm run build`; Preview command: `npx --yes wrangler@4.171.1 preview`.
- A push to a non-production branch updates that branch's Cloudflare Worker Preview; it does not promote the production Worker.
- Wrangler 4.171.1 satisfies the Worker Previews minimum version (4.135.0). The Preview URL is reported by the Cloudflare build and appears in the Worker Previews section.
- Configure Preview runtime variables and secrets separately from Production. Do not copy production secrets into a Preview unless that is explicitly intended; use a test Supabase project for isolated testing where possible.
- The current Asikon Preview needs `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` as runtime variables, plus `SUPABASE_SERVICE_ROLE_KEY` and `OPENAI_API_KEY` as secrets if the corresponding API routes are to be exercised. These values must be configured in Cloudflare Preview settings, never committed to Git.

## Required Worker runtime variables

The two public Supabase connection values are source-controlled in `wrangler.jsonc` under `vars`:

| Name | Configuration | Purpose |
|---|---|---|
| `SUPABASE_URL` | `wrangler.jsonc` → `vars` | Existing Supabase project URL |
| `SUPABASE_PUBLISHABLE_KEY` | `wrangler.jsonc` → `vars` | Browser-safe Asikon publishable key |
| `SUPABASE_SERVICE_ROLE_KEY` | Worker Secret | Server-side privileged RPC used by AI request finalization |
| `OPENAI_API_KEY` | Worker Secret | Server-side AI Tutor provider key |
| `OPENAI_MODEL` | Worker Variable, optional | Defaults to `gpt-4.1-mini` |
| `APP_DOMAIN_VERIFIED` | Worker Variable, optional | Set to `false` initially; change to `true` in `wrangler.jsonc` only after the apex domain and auth journey are verified to enable browser-only legacy-host redirects |

The Supabase URL and publishable key are public client configuration values, not privileged credentials. Keep them in `wrangler.jsonc` so every GitHub-triggered Wrangler deployment receives the same runtime bindings. They do not belong only in **Settings → Build → Build variables and secrets**: build-time variables are available to the CI build/deploy commands, not to the Worker at request time.

Add `SUPABASE_SERVICE_ROLE_KEY` and `OPENAI_API_KEY` as **Secret** values under **Workers & Pages → asikon → Settings → Variables and Secrets**. Wrangler deployments preserve Worker Secrets, but do not put their values in GitHub, browser code, build variables, or public build artifacts. The Cloudflare API token selected for deployment authorizes Wrangler to publish the Worker; it does not provide the runtime Supabase or OpenAI credentials.

## API behavior

The Cloudflare Worker implements the authenticated application API contract:

- `GET /api/config` — returns the Supabase URL and publishable key only.
- `POST|DELETE /api/student` — authenticated daily-plan, check-in and Asikon-only data deletion operations.
- `GET|POST /api/ai-chat` — authenticated AI Tutor availability and conversation processing.
- `GET|POST|PATCH /api/voice-session` — authenticated voice-session lifecycle.

All authenticated routes verify the Supabase user and confirmed email. Service-role and OpenAI credentials are read only from Worker secrets.

## Supabase Auth redirects

In Supabase Auth URL Configuration, allow the deployed app origin and recovery destination:

- `https://asikon.com/`
- `https://asikon.com/#recovery`

Keep existing `workers.dev` and Vercel URLs until the domain migration and real account journey are verified. Do not change the shared project's Site URL without a separate migration decision.

## Verification

After the domain is active and the Worker is deployed:

1. Open `https://asikon.com/` and confirm the startup recovery overlay no longer appears.
2. Open `/api/config`; it should return `configured: true` after the two public Supabase variables are set. It must not expose service-role or OpenAI secrets.
3. Test a real test account: email confirmation, sign-in, sign-out and password reset.
4. Test Home, Learning, Chat, Dashboard and Profile.
5. Test daily-plan generation, check-in save and account-scoped data deletion using a disposable test account.
6. Test AI Tutor only after the OpenAI and service-role secrets are configured.
7. Confirm the service worker updates and that API responses are never cached.
8. Test `www.asikon.com` redirects to `asikon.com`; test browser redirects from the legacy workers.dev host only after setting `APP_DOMAIN_VERIFIED=true`; verify an already-installed APK still works on workers.dev.

A successful build is not proof that runtime secrets, Supabase Auth redirects, email delivery, AI calls or Android WebView bridging work. The Vercel project is the temporary landing page, not an app rollback host. Do not promote the domain or enroll real students until account isolation, security, privacy, consent, retention and operational checks are complete.
