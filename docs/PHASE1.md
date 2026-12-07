# Phase 1 deployment

The student app uses Supabase Auth and PostgreSQL in the existing shared project `howlgoylhbuorzlojpaj`. Student tables and RPCs use the `asikon_` prefix. Vercel serves the existing `docs` project, builds the browser bundle, and hosts authenticated API endpoints. The six pages share one cloud record. Chat handles guided check-ins; AI Chat is a separate, authenticated tutor. Dashboard combines Overview, Planning and Progress in top tabs. The older browser and research-pilot records remain separate and can be imported explicitly as demo notes.

## Local checks

```bash
cd docs
npm ci
npm test
npm run build
```

The database integration test runs the actual migration in embedded PostgreSQL with two authenticated roles. It checks ownership, protected writes, retries, transactional check-in completion, and deletion cascades. It does not verify hosted email delivery or the AI provider.

## Cloud setup

1. Use the existing shared Supabase project. The Asikon migrations under `supabase/migrations` create separate student tables, ownership policies and transactional functions.
2. Keep the shared project's current Site URL. Add `https://asikon.vercel.app/` and `https://asikon.vercel.app/#recovery` to its additional redirect destinations. For preview testing, allow only the specific preview hostname being tested. Email registration and email confirmation are enabled in this project.
3. Configure a sender and SMTP service in Supabase Auth before enrolling real students. The default sender has restricted recipients and rate limits. Verify both confirmation and password-reset messages with actual test inboxes.
4. Set `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` in Vercel. Add `SUPABASE_SERVICE_ROLE_KEY`, `OPENAI_API_KEY` and optionally `OPENAI_MODEL` for tutoring. Privileged keys belong only in the encrypted server environment. Never commit key values. The profile data-deletion operation uses the student's verified session and deletes only Asikon records.
5. The Vercel root remains `docs`. Its build command is `npm run build` and output is `dist`, declared in `docs/vercel.json`. Push a preview branch first and verify the complete journey before merging to `main`.

## Acceptance checks

- Register, verify email, sign in, reset password, sign out, and sign in on another device.
- Create courses/topics, generate the daily plan twice, complete/reschedule tasks, and confirm the same cloud records on both devices.
- Submit correct/incorrect practice, reload halfway through a check-in, confirm its summary, and verify exactly one next task.
- Use two accounts to verify isolation. Confirm a token from one account cannot modify the other account’s task or session.
- Test AI unavailable, provider timeout, session expiry, offline saves and retry messages. AI failures must not produce a fabricated response.
- Export records, import old demo records once, and delete a test student's Asikon data. Verify cloud learning records are removed, the shared login and other apps' records are retained, and sign-out clears the screen.
- Open a previously cached app to verify migration to the new shell. Authenticated responses and Supabase requests must remain outside the service-worker cache.

## Product limits

Reminder delivery happens while the app is open. Topic statuses describe observed practice and are provisional. Research-model results stay in the research workspace. Research contact preference is separate from participation in an approved study. No student enrollment or teacher evaluation is implied by a successful build.
