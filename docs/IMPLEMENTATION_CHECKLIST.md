## Course catalog — phased implementation

- [x] Phase 0 architecture, existing data model, Learning integration points and migration risks audited.
- [x] Phase 1 additive schema prepared for categories/subcategories, platform roles, public courses, bilingual localizations, curriculum hierarchy, curated resources, and audit records.
- [x] RLS permission matrix and compatibility/security regression test added.
- [x] New-branch GitHub CI run 214 passed: database 7/7 (including category seed idempotency), UI 21/21 (including new catalog tests), Worker runtime 7/7, startup 2/2, build/output verification and syntax checks.
- [x] Phase 2 Learning Course Catalog UI, category navigation, search/filter, bilingual course detail and curriculum/resource views implemented on the feature branch.
- [x] Seed migration prepared for 12 bilingual CS & Technology categories; no placeholder courses are seeded.
- [x] Cloudflare branch Preview reports Deployed for the latest app-source commit; manual Android/browser smoke test remains pending.
- [ ] Apply Phase 1 and category-seed migrations to an approved Supabase development database; production schema remains unchanged.
- [ ] Review the latest hosted Cloudflare branch Preview on a real mobile browser; do not use the `asikon.asikon.workers.dev` production URL for this check.
- [ ] Phase 3 student mobile Add Course and private custom courses/resources.
- [ ] Phases 4–10 roadmap, mentorship, assessments/projects, certificates, enrollment, catalog population and release QA.

# Asikon implementation and release checklist

Updated: 2026-12-13. A checked implementation item is prepared code, not evidence of deployment, student benefit or a completed field test.

## Home and reliable core
- [x] Compact overview: next action, daily progress, five shortcuts, three open tasks, check-in, feedback, upcoming and dismissible Asikon updates.
- [x] Today uses the student's configured timezone; due/continued/completed check-ins have distinct labels.
- [x] Home data uses one bounded summary RPC; older detail records load explicitly in batches of 200.
- [x] Account changes discard in-memory records; authenticated data is never service-worker cached.
- [x] UI/navigation tests and build-output verification passed locally.
- [ ] Measure mobile LCP/CLS/INP on representative devices and connections. Targets: LCP <=2.5s, CLS <=0.1, INP <=200ms; these are targets, not measured results.
- [ ] Verify hosted email confirmation/reset and two real accounts across devices.

## Free AI and 15-minute study-call pilot
- [x] Feature-branch implementation prepared: Gemini Developer API is the primary text model; Groq Chat Completions is the fallback when Gemini is unavailable or rate-limited. Models are configurable (gemini-3.8-flash, openai/gpt-oss-20b); keys remain server-only Worker secrets.
- [x] Dedicated authenticated /api/voice-turn route and separate /api/ai-chat route; Vercel proxies both to the same Cloudflare Worker and Supabase account.
- [x] Explicit, versioned AI-provider consent is required before chat or voice turns. The disclosure explains Gemini Free-tier data use, Groq fallback, device speech processing and identifier redaction.
- [x] Server-side per-account quotas prepared: 20 daily chat messages and one 900-second daily study call, with separate counters and idempotent request/call reservation.
- [x] Android native SpeechRecognizer/TextToSpeech bridge and browser speech fallback prepared for Bangla and English; typed answers remain available when a device voice is missing.
- [x] Guided Practice fallback prepared when both configured providers are unavailable; saved conversation history and practice remain available.
- [x] Voice-call transcript stays in browser memory and is not written to asikon_messages or another Asikon table. It is sent to the consented AI provider for replies/summary; only compact checked-answer evidence and the student-approved summary/next-day task are stored. Raw audio is not recorded or uploaded by Asikon.
- [x] Additive schema prepared for provider consent, usage quotas, answer evidence, approved summaries and call attendance. Learning-data deletion also removes these new records.
- [ ] Add GEMINI_API_KEY and, preferably, GROQ_API_KEY as Cloudflare Worker secrets. No key is committed or embedded in the app. Without at least one key the chat status correctly remains “AI service is not connected.”
- [ ] Run the new additive Supabase migration on an approved development project. No production database migration has been applied.
- [x] GitHub PR database, UI, Worker, build, routing and Android development-build checks pass.
- [x] Cloudflare branch Preview deployed; Vercel Preview is ready. These are preview environments only.
- [ ] Add the Worker provider secrets and apply the migration to an approved development database; then test authenticated routes using a disposable student account.
- [ ] Rebuild and sign the release Android APK with the preserved release keystore; CI has produced a successful development build, not a signed release APK.
- [ ] Physical Android test: locked-screen invitation, permission denial, Bengali/English speech, typed fallback, 14-minute summary, 15-minute stop, network interruption and next-day continuity.
- [ ] Verify that chat quota exhaustion does not consume the separate daily call allowance, and that two devices cannot reserve two calls on the same local day.

## Android invitation and device behavior
- [x] Dedicated Android application uses the same Asikon Supabase account as the web app.
- [x] Opt-in invitation preferences; daily local scheduling in the profile timezone; Answer/Decline, reboot and timezone rescheduling; sign-out/pause cancels local invitations.
- [x] Open-web-app invitation prepared. Closed-browser delivery is outside this pilot.
- [ ] Full-screen lock-screen call experience and ongoing microphone foreground service are not implemented yet.
- [ ] Missed/declined call records, five-minute retries (maximum two) and server-side attendance synchronization are not implemented yet.
- [ ] Native call setup page for microphone, Bengali speech, exact alarm, full-screen intent and battery optimization remains to be implemented.
- [ ] Confirm exact/inexact alarm behavior, Android notification permissions, reboot, timezone/DST, force-stop and battery restrictions on physical devices.
- [ ] Confirm native microphone permission, TextToSpeech language availability and SpeechRecognizer behavior on representative Android devices.
- [ ] This is an in-app audio study session, not a PSTN/telephone-number call. Lock-screen/background audio behavior is not yet physically verified.

## Personalized learning and teacher support
- [x] Revision list derives unresolved questions from latest correctness evidence; correct retries clear them.
- [x] Weekly participation report and provisional knowledge labels; no automatic mastery/risk claim.
- [x] Verified-teacher directory is administrator-managed; students explicitly link, share individual reports, and revoke access.
- [x] Five-category 0–2 rubric, timestamped independent reviews, Home feedback preview; SQL ownership/verification/revocation tests passed.
- [ ] Verify actual teachers through the study lead and enroll their existing accounts.
- [ ] Conduct real reviews under the research protocol. No reviews were fabricated or collected by this update.
- [ ] Validate live-app feature equivalence before using OULAD models for individual risk. UI currently reports insufficient evidence.
- [ ] Secure CoMTA permission or an authorized alternative before KT training/production integration.

## Research and releases
- [x] Existing aggregate benchmark artifacts retained; model parity/research regression suites passed.
- [x] Submission-readiness checklist documents remaining author, ethics, format and validation work.
- [ ] Complete approved real-student study and any pre/post learning-outcome evaluation.
- [ ] Finalize paper, thesis, DOCX/PDF and slides after supervisor review. Existing research documents remain drafts.
- [x] Verified production release `phase2-1` on `asikon.vercel.app`; the voice endpoint requires authentication (401 without a session).

No scientific result, teacher audit, actual phone call, learning gain, or production-ready Android delivery is inferred from a successful build.
