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
- The current Asikon Preview needs `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` as runtime variables, plus `SUPABASE_SERVICE_ROLE_KEY` and `OPENAI_API_KEY` as secrets if the corresponding API routes are to be exercised. These values must be configured in Cloudflare Preview settings, never committed to Git.

## Required Worker runtime variables

The public Supabase connection values and non-secret defaults are source-controlled in `wrangler.jsonc` under `vars`. The Worker also binds Cloudflare Workers AI as `AI`; the binding is not an API key.

| Name | Configuration | Purpose |
|---|---|---|
| `SUPABASE_URL` | `wrangler.jsonc` → `vars` | Existing Supabase project URL |
| `SUPABASE_PUBLISHABLE_KEY` | `wrangler.jsonc` → `vars` | Browser-safe Asikon publishable key |
| `SUPABASE_SERVICE_ROLE_KEY` | Worker Secret | Server-side quota, voice-session, consent and research RPCs |
| `LLM_PROVIDERS` | Worker Variable | Ordered provider list; default `gemini,groq,workers-ai` |
| `GEMINI_API_KEY` | Worker Secret | Optional Gemini free-tier API credential |
| `GEMINI_MODEL` | Worker Variable | Provider model identifier; no model is hard-coded |
| `GROQ_API_KEY` | Worker Secret | Optional Groq API credential |
| `GROQ_MODEL` | Worker Variable | Provider model identifier; no model is hard-coded |
| `WORKERS_AI_MODEL` | Worker Variable | Model identifier for the `AI` Workers AI binding |
| `OPENAI_API_KEY` | Worker Secret | Optional OpenAI fallback; appended only when configured |
| `OPENAI_MODEL` | Worker Variable | Required only when enabling the optional OpenAI text fallback |
| `AI_DAILY_CHAT_LIMIT` | Worker Variable | Per-user local-day limit; default 40 turns |
| `AI_DAILY_VOICE_MINUTES` | Worker Variable | Per-user local-day browser voice limit; default 15 minutes |
| `ASIKON_PAID_VOICE` | Worker Variable | Keep `disabled` unless paid OpenAI Realtime is intentionally enabled |
| `OPENAI_REALTIME_MODEL` | Worker Variable | Required only for the optional paid Realtime mode |
| `OPENAI_REALTIME_VOICE` | Worker Variable | Optional paid Realtime voice selection |
| `RESEARCH_ETHICS_APPROVED` | Worker Variable | Must remain `false` until written ethics approval; default false |

The Supabase URL and publishable key are public client configuration values, not privileged credentials. Keep them in `wrangler.jsonc` so every GitHub-triggered Wrangler deployment receives the same runtime bindings. They do not belong only in **Settings → Build → Build variables and secrets**: build-time variables are available to the CI build/deploy commands, not to the Worker at request time.

Add `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, `GROQ_API_KEY`, and (only if used) `OPENAI_API_KEY` as **Secret** values under **Workers & Pages → asikon → Settings → Variables and Secrets**. Set the corresponding model IDs and quota variables as non-secret Worker Variables. Do not put keys in GitHub, browser code, build variables, or public build artifacts. The Cloudflare API token selected for deployment authorizes Wrangler to publish the Worker; it does not provide runtime provider credentials.

For Vercel, configure the same names in the project's Environment Variables. Vercel uses `GEMINI_API_KEY`, `GEMINI_MODEL`, `GROQ_API_KEY`, `GROQ_MODEL`, `LLM_PROVIDERS`, `OPENAI_API_KEY`, `OPENAI_MODEL`, `AI_DAILY_CHAT_LIMIT`, `AI_DAILY_VOICE_MINUTES`, `RESEARCH_ETHICS_APPROVED`, and `SUPABASE_SERVICE_ROLE_KEY`. `WORKERS_AI_MODEL` is used only when the Cloudflare `AI` binding is present. Do not set `RESEARCH_ETHICS_APPROVED=true` until the institution has approved the study and the consent/provider review is complete.

## AI gateway and voice behavior

`docs/lib/llm.mjs` is shared by the Vercel AI-chat route and Cloudflare Worker. The default order is Gemini → Groq → Workers AI; the optional OpenAI text fallback is appended only when `OPENAI_API_KEY` and `OPENAI_MODEL` are configured. A 429, 5xx or 15-second timeout advances to the next configured provider. Provider model IDs are supplied only through environment variables; no model ID or credential is hard-coded. The gateway sends at most the last eight messages and caps output at 400 tokens. The server enforces a default 40 chat turns and 15 browser-voice minutes per user-local day.

The default voice experience uses browser SpeechRecognition and speechSynthesis inside the existing Chat page. Asikon sends recognised text to the tutor; it does not record or upload raw audio. Browser speech services may process microphone audio under the browser/vendor's own terms, which the student must acknowledge before starting. If these APIs are unsupported, the UI directs the student back to text chat. OpenAI Realtime remains a separate optional paid mode and requires `ASIKON_PAID_VOICE=enabled`, `OPENAI_API_KEY` and `OPENAI_REALTIME_MODEL`.

## Database migration and research gate

Apply `supabase/migrations/202612120001_asikon_free_ai_research.sql` to a staging Supabase project first, after reviewing the SQL and confirming that it follows the project's existing `asikon_` naming/RLS conventions. Use the repository's approved Supabase CLI workflow to apply it; this deployment build does not run migrations. Verify chat quota enforcement, browser voice metering, concept prediction timing, teacher provenance visibility and consent withdrawal in staging before applying it to production.

Study enrollment is closed by default. `RESEARCH_ETHICS_APPROVED` must remain false until written ethics approval, participant information, consent wording, provider review, recruitment and retention procedures are approved. No real participant data may be collected before that gate. The `asikon_research_export` view is service-role-only and contains pseudonymous study/day/pair/reviewer IDs without raw account, attempt, report, reply or teacher IDs.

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
