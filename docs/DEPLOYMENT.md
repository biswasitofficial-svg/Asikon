# Asikon web app deployment

The root route now serves the student-facing Asikon workspace from `docs/index.html`. Vercel's existing project uses the `docs` root directory and deploys the static site on pushes to `main`.

## Student workspace

Home, Learn, Planner, Progress and Profile are the main student sections. The workspace includes a starter set of five authored maths topics, guided practice, hints and explanations, a 25-minute focus timer, personal tasks, learning reflections, daily goals, progress summaries, local reminders, and JSON backup/restore. The app shell is installable as a PWA and caches core files for offline reopening after a successful first load.

Run locally:

```bash
python -m http.server 8000 --directory docs
node tests/student_app.test.mjs
node tests/web_models.test.mjs
node tests/original_web_demo.test.mjs
node tests/research_workspace.test.mjs
```

## Research workspace and data boundary

The separate research workspace remains available at `/research.html`. The six trained OULAD model artifacts, aggregate evaluation evidence, figures, thesis, presentation, and private Android pilot are preserved.

The public student app is a static preview. It stores student preferences, attempts, tasks, focus sessions, and reflections only in local browser storage on the current device. It does not provide real account authentication, server-side synchronization, cloud backup, background push notifications, or a live AI tutor. Reminders are shown only while the app is open. Do not collect real student records in this public preview.

A production multi-user release requires a secured backend, managed database, account authentication, server-side authorization, privacy/consent workflow, operational backups, and security review. The private invite-only adult research pilot under `pilot/` is a separate system and is not connected to this student preview.
