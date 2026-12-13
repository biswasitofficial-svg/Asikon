# Asikon architecture

## Current architecture

- **Student web app and API — Cloudflare Worker.** The `asikon` Worker serves the static student application from `docs/dist/` and handles authenticated `/api/*` requests in `docs/worker.mjs`. The app's browser source is bundled from `docs/src/main.js`. The Worker uses the Asikon-prefixed Supabase schema and exposes only the public Supabase URL/key through `/api/config`.
- **Landing page — Vercel.** The Vercel project root is `docs/`, with `docs/vercel.json` running `npm run build -- --landing`. The landing page is served at `https://asikon.vercel.app/`. Historically, the landing build also published a second app entry at `/student.html`, and a separate Cloudflare Worker named `app` was deployed from `wrangler.landing.jsonc`; these duplicated app/landing paths are being retired.
- **Supabase.** Supabase Auth and the Asikon-prefixed tables, policies and RPCs provide account identity, learning records and authenticated data operations. This change does not modify the database schema or authentication implementation.
- **AI providers.** The student Worker binds Workers AI for the explicitly enabled free-model path. Server-side OpenAI credentials support the existing voice/realtime path; provider secrets remain Worker secrets and are never exposed to browser code.
- **Android wrapper.** `android/` contains the Android WebView application, which shares the student web app's Supabase account. Existing installed APKs currently open `asikon.asikon.workers.dev`; their embedded origin cannot be changed remotely.
- **Research assets.** The Python pipeline and model/evaluation assets remain separate under `src/`, `data/`, `models/`, `evaluation/`, `figures/`, `app/`, `thesis/`, `presentation/`, `research_protocol/` and `pilot/`. The public research workspace is static content, not the authenticated student record store.

## Target architecture

- **`https://asikon.com/` and `https://www.asikon.com/`** — the student app and all `/api/*` routes are served by the single `asikon` Cloudflare Worker configured in `docs/wrangler.jsonc`. The `www` hostname redirects to the apex.
- **`https://asikon.vercel.app/`** — the temporary landing page only. The Vercel build publishes the landing page and research workspace, not a second student-app bundle. Legacy Vercel `/student` paths redirect to the canonical app origin.
- **`https://asikon.asikon.workers.dev/`** — retained as a compatibility origin. Once the owner verifies the custom domain and changes `APP_DOMAIN_VERIFIED` to `true` in `wrangler.jsonc`, browser HTML navigation redirects to `https://asikon.com/`. Android WebView traffic and API requests remain served on workers.dev so already-installed APKs keep their original same-origin JavaScript bridge and API calls.

The app origin is defined once in `docs/app-config.mjs` as `APP_ORIGIN`. The Worker and web build import it; the Android build script reads it to generate the Java constant used by the WebView. The landing page uses a build-time placeholder replaced from the same config. Change the origin there rather than scattering new domain literals across the codebase.

## Hosting configuration and retirement notes

- `docs/wrangler.jsonc` is the only active Cloudflare deployment config. It declares custom-domain routes for `asikon.com` and `www.asikon.com` while retaining `workers_dev: true`.
- `docs/wrangler.landing.jsonc` is retained for history/reference only. It is **unused**; the production workflow no longer builds or deploys the Cloudflare landing Worker. The already-deployed `app.asikon.workers.dev` Worker may continue serving its last version until it is explicitly retired in Cloudflare.
- `docs/api/` and `docs/lib/` are **deprecated legacy Vercel API handlers**. The production student app uses the Cloudflare Worker API. Do not delete these directories in this step.

Before removing the deprecated Vercel handlers or the unused landing Worker, verify:

1. The app on `asikon.com` passes the full sign-in, confirmation, recovery, sign-out and account-isolation journey using Supabase Auth redirects.
2. All four Worker API surfaces (`/api/config`, `/api/student`, `/api/ai-chat`, `/api/voice-session`) are exercised in production and match the expected request/response contracts.
3. Cloudflare logs and Vercel function logs show no legitimate traffic to the old Vercel handlers over an agreed observation window; check Android versions, old bookmarks and any clients still using relative Vercel API URLs.
4. Existing APKs and the new APK both work, including microphone permissions, reminders, voice lifecycle and authenticated requests; old workers.dev compatibility is not removed prematurely.
5. The Vercel landing page, APK download URL, old auth callback links and research workspace work without the old Cloudflare landing Worker.
6. No external workflow, integration or rollback procedure still depends on `docs/api/`, `docs/lib/` or `wrangler.landing.jsonc`; retain a recoverable source-control history before deletion.

## Boundaries

This hosting migration does not change app features, Supabase schema, auth behavior, AI policy, research model training/evaluation, research datasets or the separate university pilot. A successful build or HTTP response is not proof of a physical Android test, live voice connectivity or research validation.
