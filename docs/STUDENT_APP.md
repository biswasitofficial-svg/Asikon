# Asikon Student App

## Navigation

The app has exactly **five main pages**:

- **Home** — daily focus, next task, check-in and shortcuts.
- **Learning** — courses, topics, practice questions, hints, explanations and notes.
- **Chat** — the only chat page. It contains Daily Check-in and AI Tutor modes. Study Tutor and Academic Help are options inside AI Tutor, not separate navigation pages.
- **Dashboard** — one page with Overview, Planning and Progress tabs.
- **Profile** — account settings, academic/study preferences, reminder time, data export, sign-out and Asikon-only data deletion.

Desktop navigation appears at the top. Mobile navigation uses one five-item bottom bar.

## Run and test

Use Node.js 22:

```bash
cd docs
npm ci
npm test
npm run build
```

For a complete local cloud flow, configure the Vercel environment variables and run `vercel dev` from this directory. A static HTTP server can preview the generated browser shell but does not execute the API routes.

## Cloud and AI configuration

The student app uses Supabase Auth and Asikon-prefixed cloud tables. The browser uses the publishable Supabase key; privileged keys remain server-side.

Set these encrypted environment variables in Vercel:

- `SUPABASE_URL`
- `SUPABASE_PUBLISHABLE_KEY` (or `SUPABASE_ANON_KEY`)
- `SUPABASE_SERVICE_ROLE_KEY` — server only
- `OPENAI_API_KEY` — server only
- `OPENAI_MODEL` — optional; defaults to `gpt-4.1-mini`

The browser calls the authenticated `/api/ai-chat` endpoint. If the AI key is absent, the app reports that AI tutoring is not connected; it must not invent an answer.

## Data and limitations

Student learning records are stored in the Asikon Supabase tables and are scoped to the authenticated account. The Research Workspace at `/research.html` is separate: it uses synthetic browser-local state and aggregate research evidence, not a student's authenticated profile.

Reminders appear while the app is open; background push delivery is not implemented. This Phase 1 preview still requires real-account email verification/reset testing, a production environment review and full device QA before real student rollout. Do not use unverified research risk estimates for automated academic decisions.
