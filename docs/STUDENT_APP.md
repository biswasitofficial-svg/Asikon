# Asikon Student App

The production app source is isolated in `docs/student-app/`. Shared npm/build/test tooling remains in `docs/`.

## Navigation

The app has exactly **five main pages**:

- **Home** — daily focus, next task, check-in and shortcuts.
- **Learning** — courses, topics, practice questions, hints, explanations and notes.
- **Chat** — the only chat page. It contains Daily Check-in and AI Tutor modes. Study Tutor and Academic Help are options inside AI Tutor, not separate navigation pages.
- **Dashboard** — one page with Overview, Planning and Progress tabs.
- **Profile** — account settings, academic/study preferences, reminder time, data export, sign-out and Asikon-only data deletion.

Desktop navigation appears at the top. Mobile navigation uses one five-item bottom bar.

## Run and test

Use Node.js 22 from the `docs/` directory:

```bash
npm ci
npm test
npm run build
npm run verify:build
```

The production Cloudflare entry point is `student-app/worker.mjs`, configured by `wrangler.jsonc`. The build bundles `student-app/src/main.js` and writes generated assets to `dist/`.

## Cloud and AI configuration

The student app uses Supabase Auth and Asikon-prefixed cloud tables. The browser uses the publishable Supabase key; privileged keys remain server-side.

Configure these values as Cloudflare Worker runtime variables/secrets:

- `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` — public runtime variables in `wrangler.jsonc`.
- `SUPABASE_SERVICE_ROLE_KEY` — Secret; server only.
- `OPENAI_API_KEY` — Secret; server only.
- `OPENAI_MODEL` — optional; defaults to `gpt-4.1-mini`.
- `FREE_LLM_PROVIDER`, `GEMINI_API_KEY`, `GROQ_API_KEY` — optional free-provider configuration; follow the consent and privacy gate in `DEPLOYMENT.md`.

The browser calls the authenticated `/api/ai-chat` endpoint. If AI is not configured, the app must not invent an answer; the guided-practice fallback remains available.

## Data and limitations

Student learning records are stored in Asikon Supabase tables and scoped to the authenticated account. The Research Workspace at `/research.html` is separate: it uses synthetic browser-local state and aggregate research evidence, not a student's authenticated profile.

Reminders appear while the app is open; background push delivery is not implemented. Real-account email verification/reset testing, a production environment review and full device QA remain required before real student rollout. Do not use unverified research risk estimates for automated academic decisions.
