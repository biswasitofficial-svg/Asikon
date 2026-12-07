# Asikon Student Workspace

The root page is now a mobile-first student workspace with five sections: Home, Learn, Planner, Progress and Profile. It includes five starter mathematics topics, guided practice with hints and worked explanations, a focus timer, personal task list, learning reflections, daily goal, weekly activity summary, local reminder, and JSON backup/restore. The app shell is installable as a PWA and can cache its core files for offline reopening after the first successful visit.

## Run locally

```bash
python -m http.server 8000 --directory docs
# Open http://localhost:8000
node tests/student_app.test.mjs
node tests/web_models.test.mjs
node tests/original_web_demo.test.mjs
node tests/research_workspace.test.mjs
```

## Data and production boundary

The student workspace is a static preview. It stores profile, practice attempts, tasks, focus sessions and reflections in local browser storage on the current device. It does not provide real account authentication, server-side synchronization, cloud backup, background push notifications, or a live AI tutor. Its reminder is shown only while the app is open. The sample exercise library is a starter set, not a complete syllabus. The separately linked Research Workspace remains available at `/research.html`.

Do not collect real student records in this public static preview. A production multi-user release requires a secured backend, managed database, account authentication, server-side authorization, privacy and consent workflow, operational backups, and security review. The private invite-only adult research pilot under `pilot/` is a separate system and is not silently connected to this student preview.
