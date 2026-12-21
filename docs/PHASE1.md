# Phase 1 — cloud student application

## Product navigation

The student application has **five navigation destinations**:

1. **Home** — daily focus, check-in entry point and next tasks.
2. **Learning** — courses, topics, scored practice and notes.
3. **Chat** — the single chat page. Daily Check-in and AI Tutor are modes within this page; Study Tutor and Academic Help are options inside the AI Tutor mode.
4. **Dashboard** — one page with Overview, Planning and Progress tabs.
5. **Profile** — account details, study routine, reminders, export, sign-out and Asikon-only learning-data deletion.

The navigation is at the top on desktop and in a five-item bottom bar on mobile. Do not add a separate AI Chat navigation destination.

## Architecture and data boundary

- The active student app source is in `docs/student-app/src/`; `docs/build.mjs` bundles it into `docs/dist/phase1.js`.
- Vercel's project root is `docs/`. API functions are in `docs/student-app/api/`; shared server helpers are in `docs/student-app/lib/`.
- Student sign-in uses the existing shared Supabase project. All Asikon learning tables and RPCs use the `asikon_` prefix.
- Authenticated records are owned by the signed-in user and protected by Supabase policies. The deletion flow removes only Asikon learning records; it does not delete shared Auth identities or other applications' records.
- The separate Research Workspace at `/research.html` uses synthetic browser-local state and aggregate benchmark evidence. It is not the same database or identity as a real student account.
- The private Android university pilot in `pilot/` is a separate system.

## Local checks

Use Node.js 22:

```bash
cd docs
npm ci
npm test
npm run build
```

The app test suite covers the student routes, UI behavior, database migration/isolation and research browser-model modules. The build produces a clean `dist/` directory using an explicit runtime allow-list; legacy prototypes and source-only files are not shipped.

## Cloud setup

1. Use the existing shared Supabase project. The migrations in `../supabase/migrations/` create Asikon-only tables, ownership policies and transactional functions.
2. Keep the shared project's current Site URL. Add `https://asikon.vercel.app/` and `https://asikon.vercel.app/#recovery` to the additional redirect destinations. For preview testing, allow only the exact preview hostname being tested.
3. Configure a verified sender and SMTP service in Supabase Auth before enrolling real students. Test both confirmation and password-reset emails with real inboxes.
4. Configure the following encrypted Vercel environment variables:
   - `SUPABASE_URL`
   - `SUPABASE_PUBLISHABLE_KEY` (or `SUPABASE_ANON_KEY`)
   - `SUPABASE_SERVICE_ROLE_KEY` (server only)
   - `OPENAI_API_KEY` (server only; required for live AI tutoring)
   - `OPENAI_MODEL` (optional)
5. Keep Vercel's project root set to `docs`, build command `npm run build`, and output directory `dist`.
6. Deploy a preview branch first. Complete the acceptance checks below before merging the draft PR to `main`.

## Acceptance checks

- Register, verify email, sign in, reset password, sign out and sign in on another device.
- Create courses/topics, generate the daily plan twice, complete/reschedule tasks, and confirm cloud records on two devices.
- Submit correct/incorrect practice, reload during a check-in, confirm its summary and verify exactly one next task.
- Use two accounts to verify isolation. Confirm one account's token cannot modify another account's task, session or messages.
- Test AI unavailable, provider timeout, session expiry, offline saves and retry messages. AI failures must not produce fabricated responses.
- Export records, import legacy demo notes once, and delete a test student's Asikon learning data. Verify shared Auth identities and other apps' records remain intact.
- Open a previously cached app to verify service-worker migration. Authenticated API responses and Supabase requests must never enter the service-worker cache.

## Known release gates and limits

A passing preview build does not prove hosted email delivery, production credentials or a successful real-account journey. Reminder delivery is browser-open only; background push notifications are not implemented. Topic status is provisional practice evidence, not a validated mastery diagnosis. Research risk estimates are not used for automated student decisions. Real student recruitment, teacher audits and learning-impact claims require separately approved and completed research procedures.

## Continuity for the legacy student demo

- Guided Practice uses the existing scored questions inside the single Chat page alongside Daily Check-in and AI Tutor.
- Dashboard → Planning includes the 25-minute focus timer, personal tasks, and study reflections. Completed focus sessions and personal tasks are stored in Asikon-owned cloud tables and sync across signed-in devices; reflections are saved as private Learning notes. A running timer is temporarily held on the current device until saved.
- Profile opens original student-demo JSON backups and legacy records from the same browser. This is a local archive, not a cloud overwrite. A learner may explicitly copy eligible historical activity as Learning notes. Export includes current cloud records, browser-local tasks and focus history, and any opened archive.
- The separate research workspace is unchanged. Previous build history is retained for rollback; the legacy student interface is not emitted by the production build.

## Current phase 2 implementation

Home is now a compact account overview using `asikon_home_summary`. Details load at most 200 records per table initially, with explicit older-record loading. Dashboard adds a Teacher tab; Learning adds Revision. Mobile navigation has four destinations, with Profile in the header/sidebar.

`api/voice-session.js` connects WebRTC to OpenAI Realtime after authentication and explicit voice consent. Approved summaries, invitation preferences, verified teacher links, explicitly shared reports and independent reviews use additive Asikon-only tables. New teacher verification and announcement editing are restricted to trusted administrators; users cannot self-verify as teachers.

See [implementation checklist](IMPLEMENTATION_CHECKLIST.md), [Android setup](../android/README.md), and [research submission checklist](../research/research_protocol/SUBMISSION_CHECKLIST.md). These distinguish implemented/tested code from pending live-provider, real-device and research validation. Existing `pilot/` remains a separate preserved research system.
