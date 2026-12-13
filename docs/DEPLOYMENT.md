# Asikon Cloudflare deployment

## Cloudflare Workers & Pages build settings

The Cloudflare Worker project root is `docs/`. The student application source is isolated in `docs/student-app/`; shared build/test tooling and the generated `dist/` directory remain at the project root.

| Setting | Value |
|---|---|
| Production branch | `main` |
| Root directory | `docs` |
| Build command | `npm ci && npm run build` |
| Deploy command (production only) | `npx --yes wrangler@4.173.0 deploy --config wrangler.jsonc` |
| Preview command (non-production branches) | `npx --yes wrangler@4.173.0 preview --config wrangler.jsonc` |

`wrangler.jsonc` is the deployment source of truth. It points to `student-app/worker.mjs` and binds the generated `dist/` directory as static assets. The `/api/*` paths run through the Worker first. Do not deploy the source directory as the static asset directory: `phase1.js` is generated inside `dist/`, not committed beside `student-app/index.html`.

The production workflow has separate student and landing build steps. Both use the shared Worker entry. The student Worker uses `wrangler.jsonc` and the landing Worker uses `wrangler.landing.jsonc`. See [the architecture](ARCHITECTURE.md).

## Domain setup

1. Add `asikon.com` to the Cloudflare account that owns the Workers. Copy the assigned nameservers to the domain registrar and wait for the zone to show **Active**.
2. In Supabase Auth URL Configuration add `https://app.asikon.com/` and `https://app.asikon.com/#recovery`. Keep the existing callback entries and shared Site URL during migration.
3. In GitHub **Settings → Secrets and variables → Actions**, add `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. The token needs Workers deployment access and the zone permissions required to manage the custom domains.
4. On an approved release, uncomment the `custom_domain` route entries in both Wrangler configs. Verify the three domains, certificates, auth callbacks, and app and API before switching public links.
5. Set `customDomainsEnabled` to `true` in `domains.json` and publish the link cutover. Verify apex and www routing, scan the download QR, and check the legacy student hostname with a previously installed APK. Keep Vercel available through verification. To roll back public links, restore the switch to `false` and republish.

## Safe branch Preview update

- Keep `main` as the production branch. Do not change the production branch or run `wrangler deploy` for a feature branch.
- Enable Preview Builds under **Workers & Pages → asikon → Settings → Build → Branch control**.
- Root directory: `docs`; build command: `npm ci && npm run build`; Preview command: `npx --yes wrangler@4.173.0 preview --config wrangler.jsonc`.
- A push to a non-production branch updates that branch's Cloudflare Worker Preview; it does not promote the production Worker.
- Wrangler 4.173.0 supports the current Worker Preview workflow. The Preview URL is reported by the Cloudflare build and appears in the Worker Previews section.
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
| `FREE_LLM_PROVIDER` | Worker Variable, optional | Defaults to `workers-ai`; set to `gemini-groq` to enable Gemini → Groq → verified Workers AI fallback |
| `GEMINI_API_KEY` | Worker Secret, optional | First provider in `gemini-groq` mode |
| `GROQ_API_KEY` | Worker Secret, optional | Second provider in `gemini-groq` mode |

The Supabase URL and publishable key are public client configuration values, not privileged credentials. Keep them in `wrangler.jsonc` so every GitHub-triggered Wrangler deployment receives the same runtime bindings. They do not belong only in **Settings → Build → Build variables and secrets**: build-time variables are available to the CI build/deploy commands, not to the Worker at request time.

Add `SUPABASE_SERVICE_ROLE_KEY` and `OPENAI_API_KEY` as **Secret** values under **Workers & Pages → asikon → Settings → Variables and Secrets**. Wrangler deployments preserve Worker Secrets, but do not put their values in GitHub, browser code, build variables, or public build artifacts. The Cloudflare API token selected for deployment authorizes Wrangler to publish the Worker; it does not provide the runtime Supabase or OpenAI credentials.

If you explicitly enable the alternate free-provider mode, add `GEMINI_API_KEY` and `GROQ_API_KEY` under **Workers & Pages → asikon → Settings → Variables and Secrets** as **Worker Secrets**. Never place these values in `wrangler.jsonc`, GitHub, browser code, build variables, or public build artifacts. Set `FREE_LLM_PROVIDER=gemini-groq` as a Worker runtime variable only when the student consent disclosure below is in place; leave it unset (or set to `workers-ai`) to preserve the existing provider path. Wrangler deployments preserve Worker Secrets. The Cloudflare API token selected for deployment authorizes Wrangler to publish the Worker; it does not provide runtime provider credentials.

For a CLI setup, enter each secret interactively (the value is not stored in the repository):

```bash
npx wrangler secret put GEMINI_API_KEY
npx wrangler secret put GROQ_API_KEY
```

### Gemini free-tier consent disclosure

Before enabling `FREE_LLM_PROVIDER=gemini-groq`, add a clear, affirmative disclosure to the student consent text. Relevant learning content is sent to the configured providers in order (Gemini, Groq, then verified Workers AI). **Google's Gemini API free tier may use submitted content to improve Google products.** Tell students this before they opt in, advise them not to include sensitive personal information, and do not enable the mode until the consent wording and provider data terms have been reviewed.

## API behavior

The Cloudflare Worker implements the same application API contract as the Vercel compatibility shims in root `api/`, which delegate to the implementation in `student-app/api/`:

- `GET /api/config` — returns the Supabase URL and publishable key only.
- `POST|DELETE /api/student` — authenticated daily-plan, check-in and Asikon-only data deletion operations.
- `GET|POST /api/ai-chat` — authenticated AI Tutor availability and conversation processing.

All authenticated routes verify the Supabase user and confirmed email. Service-role and OpenAI credentials are read only from Worker secrets.

## Supabase Auth redirects

In Supabase Auth URL Configuration, add the deployed Cloudflare hostname and its recovery URL to the allowed redirect URLs, for example:

- `https://asikon.asikon.workers.dev/`
- `https://asikon.asikon.workers.dev/#recovery`

Keep existing allowed URLs until the new hostname is verified. Do not change the shared project's Site URL without a separate migration decision.

## Verification

After deployment:

1. Open the root URL and confirm the startup recovery overlay no longer appears.
2. Open `/api/config`; it should return `configured: true` after the two public Supabase variables are set. It must not expose service-role or OpenAI secrets.
3. Test a real test account: email confirmation, sign-in, sign-out and password reset.
4. Test Home, Learning, Chat, Dashboard and Profile.
5. Test daily-plan generation, check-in save and account-scoped data deletion using a disposable test account.
6. Test AI Tutor only after the OpenAI and service-role secrets are configured.
7. Confirm the service worker updates and that API responses are never cached.

A successful build is not proof that runtime secrets, Supabase Auth redirects, email delivery or AI calls work. Keep Vercel available as a rollback until the Cloudflare test journey passes; the Cloudflare Worker itself does not call Vercel.
