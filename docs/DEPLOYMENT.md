# Asikon Cloudflare deployment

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
- The current Asikon Preview needs the public Supabase values and provider-order/quota/Workers AI model variables from `wrangler.jsonc`; the existing Workers AI binding and configured model provide the default free provider. Gemini and Groq are optional fallback providers. Add the service-role key secret for authenticated quota reservations. Configure Preview and Production independently. These values must be configured in Cloudflare Preview settings, never committed to Git.

## Required Worker runtime variables

The public Supabase connection values, provider order, default quotas and default Workers AI model are source-controlled in `wrangler.jsonc` under `vars`:

| Name | Configuration | Purpose |
|---|---|---|
| `SUPABASE_URL` | `wrangler.jsonc` → `vars` | Existing Supabase project URL |
| `SUPABASE_PUBLISHABLE_KEY` | `wrangler.jsonc` → `vars` | Browser-safe Asikon publishable key |
| `LLM_PROVIDERS` | `wrangler.jsonc` → `vars` | Ordered free-provider fallback: `gemini,groq,workers-ai` |
| `AI_DAILY_CHAT_LIMIT` | `wrangler.jsonc` → `vars` | Daily per-user chat limit; default 40 |
| `AI_DAILY_VOICE_MINUTES` | `wrangler.jsonc` → `vars` | Daily browser voice reservation in minutes; default 15 |
| `GEMINI_MODEL` | `wrangler.jsonc` → `vars` | Operator-selected Gemini model ID; required with `GEMINI_API_KEY` |
| `GROQ_MODEL` | `wrangler.jsonc` → `vars` | Operator-selected Groq model ID; required with `GROQ_API_KEY` |
| `WORKERS_AI_MODEL` | `wrangler.jsonc` → `vars` | Free multilingual tutor model `@cf/zai-org/glm-4.7-flash`; change only to another currently available text-generation model |
| `GEMINI_API_KEY` | Worker Secret | Gemini provider credential |
| `GROQ_API_KEY` | Worker Secret | Groq provider credential |
| `SUPABASE_SERVICE_ROLE_KEY` | Worker Secret | Server-side privileged RPC used by AI request finalization |
| `OPENAI_API_KEY` | Worker Secret, optional | Paid final fallback and optional Realtime provider key |
| `OPENAI_MODEL` | Worker Variable, optional | Operator-selected model ID for the optional paid fallback |

The Supabase URL and publishable key are public client configuration values, not privileged credentials. Keep them in `wrangler.jsonc` so every GitHub-triggered Wrangler deployment receives the same runtime bindings. They do not belong only in **Settings → Build → Build variables and secrets**: build-time variables are available to the CI build/deploy commands, not to the Worker at request time.

The Worker reports AI chat as ready only when both a provider/model and `SUPABASE_SERVICE_ROLE_KEY` are present, because the quota RPC must run before every chat request. If the secret is absent, the Chat page intentionally shows the disconnected state rather than accepting requests that will fail at quota reservation.

Add `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, and `GROQ_API_KEY` as **Secret** values under **Workers & Pages → asikon → Settings → Variables and Secrets**, or set them interactively with `npx wrangler secret put SUPABASE_SERVICE_ROLE_KEY`, `npx wrangler secret put GEMINI_API_KEY`, and `npx wrangler secret put GROQ_API_KEY` from `docs/`. The selected `GEMINI_MODEL`, `GROQ_MODEL`, and `WORKERS_AI_MODEL` identifiers are kept in `wrangler.jsonc` → `vars` so Dashboard and Wrangler deployments stay in sync. The default Cloudflare model is `@cf/zai-org/glm-4.7-flash`, a multilingual text-generation model documented as available on Workers Free. It uses the existing `AI` binding and does not require a separate provider API key. Gemini and Groq model IDs remain operator-selected variables when those optional providers are enabled. Wrangler deployments preserve Worker Secrets, but do not put their values in GitHub, browser code, build variables, or public build artifacts. The Cloudflare API token selected for deployment authorizes Wrangler to publish the Worker; it does not provide the runtime Supabase or OpenAI credentials.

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


## Free AI gateway and browser voice

The shared gateway is `docs/lib/llm.mjs`; it tries the comma-separated `LLM_PROVIDERS` in order (default `gemini,groq,workers-ai`) and appends OpenAI as the final fallback only when `OPENAI_API_KEY` is present. Each provider attempt has a 15-second timeout. Output is capped at 400 tokens and only the latest eight stored conversation messages are sent.

| Variable / binding | Type | Purpose |
|---|---|---|
| `LLM_PROVIDERS` | Worker/Vercel variable | Ordered provider IDs: `gemini,groq,workers-ai,openai`; default `gemini,groq,workers-ai`. |
| `GEMINI_API_KEY` | Secret | Google Gemini API key. |
| `GEMINI_MODEL` | Variable | Gemini model identifier selected by the operator. |
| `GROQ_API_KEY` | Secret | Groq API key. |
| `GROQ_MODEL` | Variable | Groq model identifier selected by the operator. |
| `WORKERS_AI_MODEL` | Variable | Cloudflare Workers AI model identifier; requires the `AI` binding in Wrangler. |
| `OPENAI_API_KEY` | Secret, optional | Paid final fallback and optional Realtime mode only. |
| `OPENAI_MODEL` | Variable, optional | Operator-selected OpenAI Responses API model identifier; required only when the optional OpenAI fallback is enabled. |
| `AI_DAILY_CHAT_LIMIT` | Variable, optional | Daily per-user chat-turn cap; defaults to 40. |
| `AI_DAILY_VOICE_MINUTES` | Variable, optional | Daily per-user voice cap in minutes; defaults to 15. The server reserves the full allowance when a browser voice call starts; ending early does not refund it. |
| `ASIKON_RESEARCH_ENABLED` | Variable, optional | Research logging and the OULAD support offer remain disabled unless set to `true` after institutional ethics approval. Default: disabled. |\n| `EARLY_SUPPORT_MODEL_JSON` | Secret or protected runtime variable | JSON output from `python scripts/export_day28_lr.py`; enables the frozen OULAD day-28 support-offer scorer for consenting users only. |\n| `EARLY_SUPPORT_OFFER_THRESHOLD` | Variable, optional | Internal threshold for a neutral revision invitation; defaults to 0.5. Never expose the probability or a risk label to students. |
| `SUPABASE_SERVICE_ROLE_KEY` | Secret | Server-side research logging and existing AI request finalization. |

Do not set secrets as build variables, commit keys, or expose them to browser code. The in-chat browser voice mode uses device SpeechRecognition and speechSynthesis; Asikon sends recognized text only, not audio. Browser speech services may have their own processing terms. If unsupported or denied, students return to text chat. Existing OpenAI Realtime remains an optional paid mode.

Apply the additive migration in `supabase/migrations/20261212000100_asikon_ai_research.sql` to a development database first. Quotas are enforced server-side through the authenticated atomic reservation RPC. Review quota semantics and provider availability in the target Cloudflare/Vercel runtime before production.


To prepare the optional OULAD support scorer, run `python scripts/export_day28_lr.py` against the already-committed `models/risk_28_Logistic_Regression.joblib`. This script only serializes fitted coefficients and scaler values; it does not fit or retrain. Store the generated JSON as the protected `EARLY_SUPPORT_MODEL_JSON` runtime variable. The model is trained on UK distance-learning data and is **not validated for Asikon users**. Research logging and scoring remain disabled unless `ASIKON_RESEARCH_ENABLED=true` is explicitly set after institutional ethics approval; scoring is limited to the first 28 days of app activity and only for users who separately consent. The only student-facing output is a neutral offer such as “Want a 10-minute revision?” The probability, threshold, risk label and model features must never be displayed to a student. Do not enable this variable before ethics approval and consent procedures are active.

Voice quota policy: the full configured daily voice allowance is reserved atomically at call start, and the browser call is stopped at that duration. This intentionally conservative reservation prevents repeated short-call sessions from bypassing the daily limit; an early-ended call does not refund reserved seconds.
