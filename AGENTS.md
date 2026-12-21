# Asikon development instructions

## Required development history

For every implementation, bug fix, configuration change or deployment, update the root `DEVELOPMENT_LOG.md` in the same change. Keep it chronological, with the newest entry first. Record the actual date/time in UTC and Asia/Dhaka, the user-facing problem, what code/configuration changed and why, affected paths, exact verification commands and observed results, and remaining limitations. Link to source/tests and immutable commit references when available. When reconstructing earlier work, use Git timestamps and mark the entry as reconstructed; do not invent work-session times.

Distinguish prepared, locally tested, published and physically verified changes. An HTTP 200 or successful build is not proof of mobile rendering, voice connectivity or research validation. Keep credentials, raw learner records and identifying student data out of logs and GitHub. Existing user authorization and push-codeword preferences remain in force.

## Current architecture

The production student app source is isolated in `docs/student-app/`; its browser bundle starts at `docs/student-app/src/main.js` and its Cloudflare Worker is `docs/student-app/worker.mjs`. The public Vercel research overview is isolated in `research/public/`; its canonical data lives in `research/evaluation/`. Keep raw research and student identity data out of public builds. The original project presentation lives in `docs/landing-page/` at /project.html. Shared build/test tooling and deployment configuration remain in `docs/`. Shared Supabase objects owned by this application use the `asikon_` prefix. Do not alter other applications' objects. `pilot/` is a separate preserved research system; `android/` uses the current Asikon web app and account. See `docs/IMPLEMENTATION_CHECKLIST.md` for release gates and `research/research_protocol/SUBMISSION_CHECKLIST.md` for unfinished research.
