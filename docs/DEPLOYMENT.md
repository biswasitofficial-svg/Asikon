# Asikon Cloudflare deployment

## Vercel AI Tutor runtime configuration

The student website currently uses the Vercel project at `https://asikon.vercel.app`. Its `/api/ai-chat` function runs in Vercel, so it cannot use the Cloudflare Workers AI `env.AI` binding directly. Configure at least one provider below in **Vercel → Project → Settings → Environment Variables**.

| Variable | Type | Required | Purpose |
|---|---|---|---|
| `LLM_PROVIDERS` | Environment variable | Recommended: `gemini,groq` | Ordered provider fallback for Vercel. Do not include `workers-ai` here; that binding exists only in the Cloudflare Worker runtime. |
| `GEMINI_API_KEY` | Secret | One provider required | Gemini API credential. |
| `GEMINI_MODEL` | Environment variable | With Gemini | Operator-selected Gemini model ID; no model ID is hard-coded in the API. |
| `GROQ_API_KEY` | Secret | One provider required | Groq API credential. |
| `GROQ_MODEL` | Environment variable | With Groq | Operator-selected Groq model ID. |
| `SUPABASE_SERVICE_ROLE_KEY` | Secret | Required | Server-only credential for atomic daily quota reservation and reply finalization. |
| `AI_DAILY_CHAT_LIMIT` | Environment variable | Optional | Per-user daily chat limit; defaults to 40. |
| `AI_DAILY_VOICE_MINUTES` | Environment variable | Optional | Per-user daily browser voice allowance; defaults to 15 minutes. |
| `OPENAI_API_KEY` | Secret | Optional | Paid final fallback only when configured. |
| `OPENAI_MODEL` | Environment variable | Optional | Operator-selected OpenAI model ID. |

The gateway tries the configured providers in order, sends at most the last eight messages, caps output at 400 tokens and moves to the next provider on rate limiting, server errors or a 15-second timeout. The server checks the user's daily quota before calling a provider. If no provider is configured or every provider fails, the API returns an error rather than storing a fallback message as a successful AI answer.

**Important:** setting `WORKERS_AI_MODEL` in Wrangler does not configure the Vercel API. To use Cloudflare Workers AI instead, the app must call the separately deployed Worker endpoint; that is a different deployment route. Never place provider or Supabase service-role secrets in browser variables such as `VITE_*` or `NEXT_PUBLIC_*`.

After changing Vercel environment variables, redeploy the Vercel project so the serverless function receives them. Then sign in with a confirmed test account and check `GET /api/ai-chat`: `configured` should be `true` only when both a provider/model and the quota service secret are present.

## Cloudflare Workers & Pages build settings

The Cloudflare Worker project root is `docs/`.

| Setting | Value |
|---|---|
| Production branch | `main` |
| Root directory | `docs` |
| Build command | `npm ci && npm run build` |
| Deploy command (production only) | `npx --yes wrangler@4.171.1 deploy` |
| Preview command (non-production branches) | `npx --yes wrangler@4.171.1 preview` |

`wrangler.jsonc` is the deployment source of truth. It points Wrangler at `worker.mjs` and binds the generated `dist/` directory as static assets. The `/api/*` paths run through the Worker first. Do not deploy the source directory as the static asset directory: `phase1.js` is generated inside `dist/`, not committed beside `index.html`.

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

The Supabase URL and publishable key are public client configuration values, not privileged credentials. Keep them in `wrangler.jsonc` so every GitHub-triggered Wrangler deployment receives the same runtime bindings. They do not belong only in **Settings → Build → Build variables and secrets**: build-time variables are available to the CI build/deploy commands, not to the Worker at request time.

Add `SUPABASE_SERVICE_ROLE_KEY` and `OPENAI_API_KEY` as **Secret** values under **Workers & Pages → asikon → Settings → Variables and Secrets**. Wrangler deployments preserve Worker Secrets, but do not put their values in GitHub, browser code, build variables, or public build artifacts. The Cloudflare API token selected for deployment authorizes Wrangler to publish the Worker; it does not provide the runtime Supabase or OpenAI credentials.

## API behavior

The Cloudflare Worker implements the same application API contract as the legacy Vercel handlers:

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
