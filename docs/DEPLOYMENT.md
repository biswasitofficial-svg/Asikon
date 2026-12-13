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
- The current Asikon Preview needs SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY as runtime variables, the AI binding supplied by wrangler.jsonc, and SUPABASE_SERVICE_ROLE_KEY as a Worker secret. Do not configure an OpenAI, Gemini, Groq or other paid model key for this pilot. Use a test Supabase project for Preview where possible.

## Required Worker runtime variables and bindings

The two public Supabase connection values and the Workers AI model/limits are source-controlled in wrangler.jsonc:

| Name | Configuration | Purpose |
|---|---|---|
| SUPABASE_URL | wrangler.jsonc → vars | Existing Supabase project URL |
| SUPABASE_PUBLISHABLE_KEY | wrangler.jsonc → vars | Browser-safe Asikon publishable key |
| AI | wrangler.jsonc → ai.binding | Cloudflare Workers AI binding |
| WORKERS_AI_MODEL | wrangler.jsonc → vars | @cf/zai-org/glm-4.7-flash |
| AI_DAILY_CHAT_LIMIT | wrangler.jsonc → vars | 20 AI chat messages per account per local day |
| AI_DAILY_VOICE_MINUTES | wrangler.jsonc → vars | One 15-minute study call per account per local day |
| SUPABASE_SERVICE_ROLE_KEY | Worker Secret | Server-side quota reservation, AI request finalization and approved study-call saving |

Keep SUPABASE_SERVICE_ROLE_KEY in Workers & Pages → asikon → Settings → Variables and Secrets as a Secret. Never put its value in GitHub, browser code, build variables or public build artifacts. The Cloudflare AI binding is configured by Wrangler; it does not require an external provider API key.

The Vercel web app's /api/ai-chat and /api/voice-session routes proxy the signed-in user's request to the Cloudflare Worker. Set ASIKON_AI_WORKER_URL in Vercel only if the Worker hostname changes; otherwise the routes use https://asikon.asikon.workers.dev. Vercel does not need an OpenAI key or Supabase service-role key for these proxy routes.

Workers AI Free plan usage is subject to Cloudflare's daily Neurons allocation and model availability. The app must not fall back to a paid provider. If Workers AI returns a quota/capacity error during a call, the client switches to Guided Practice using prepared questions and hints. The account's 20-message chat quota and one 15-minute call quota are separately reserved in Supabase.

## API behavior

The Cloudflare Worker implements the same application API contract as the legacy Vercel handlers:

- `GET /api/config` — returns the Supabase URL and publishable key only.
- `POST|DELETE /api/student` — authenticated daily-plan, check-in and Asikon-only data deletion operations.
- GET|POST /api/ai-chat — authenticated Workers AI tutor availability, quota status and conversation processing.
- GET|POST|PATCH /api/voice-session — authenticated 15-minute study-call reservation, guided turns, evidence summary and student-approved next-day task.

All authenticated routes verify the Supabase user and confirmed email. The service-role key is read only from Worker secrets. No paid LLM or Realtime voice provider is configured or used by this pilot.

## Supabase Auth redirects

In Supabase Auth URL Configuration, add the deployed Cloudflare hostname and its recovery URL to the allowed redirect URLs, for example:

- `https://asikon.asikon.workers.dev/`
- `https://asikon.asikon.workers.dev/#recovery`

Keep existing allowed URLs until the new hostname is verified. Do not change the shared project's Site URL without a separate migration decision.

## Verification

After deployment:

1. Open the root URL and confirm the startup recovery overlay no longer appears.
2. Open `/api/config`; it should return `configured: true` after the two public Supabase variables are set. It must not expose the service-role key.
3. Test a real test account: email confirmation, sign-in, sign-out and password reset.
4. Test Home, Learning, Chat, Dashboard and Profile.
5. Test daily-plan generation, check-in save and account-scoped data deletion using a disposable test account.
6. Test AI Tutor only after the Workers AI binding and service-role secret are configured; confirm the selected model is @cf/zai-org/glm-4.7-flash and no paid-provider fallback exists.
7. Apply the new additive quota/evidence migration to an approved development Supabase project before testing daily limits.
8. Test one Android study call end-to-end, including native speech, 14-minute summary, 15-minute hard stop and next-day task continuity.
9. Confirm the service worker updates and that API responses are never cached.

A successful build is not proof that runtime secrets, Supabase Auth redirects, email delivery or AI calls work. Keep Vercel available as a rollback until the Cloudflare test journey passes; the Cloudflare Worker itself does not call Vercel.
