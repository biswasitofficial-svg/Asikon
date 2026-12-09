# Asikon Cloudflare deployment

## Cloudflare Workers & Pages build settings

The Cloudflare Worker project root is `docs/`.

| Setting | Value |
|---|---|
| Production branch | `main` |
| Root directory | `docs` |
| Build command | `npm ci && npm run build` |
| Deploy command | `npx --yes wrangler@4.17.1 deploy` |

`wrangler.jsonc` is the deployment source of truth. It points Wrangler at `worker.mjs` and binds the generated `dist/` directory as static assets. The `/api/*` paths run through the Worker first. Do not deploy the source directory as the static asset directory: `phase1.js` is generated inside `dist/`, not committed beside `index.html`.

## Required Worker runtime variables

Open **Workers & Pages → asikon → Settings → Variables and Secrets** and configure the runtime values:

| Name | Type | Purpose |
|---|---|---|
| `SUPABASE_URL` | Variable | Existing Supabase project URL |
| `SUPABASE_PUBLISHABLE_KEY` | Variable | Browser-safe Supabase key (or use `SUPABASE_ANON_KEY`) |
| `SUPABASE_SERVICE_ROLE_KEY` | Secret | Server-side privileged RPC used by AI request finalization |
| `OPENAI_API_KEY` | Secret | Server-side AI Tutor provider key |
| `OPENAI_MODEL` | Variable, optional | Defaults to `gpt-4.1-mini` |

The **Build variables and secrets** section is separate. The Cloudflare API token selected for deployment authorizes Wrangler to publish the Worker; it does not provide the runtime Supabase or OpenAI credentials. Never place service-role or OpenAI secrets in GitHub, browser code, or a public build artifact.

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
