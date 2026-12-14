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

Updated: 2026-12-08. A checked implementation item is not evidence of student benefit or a completed field study.

## Home and reliable core
- [x] Compact overview: next action, daily progress, five shortcuts, three open tasks, check-in, feedback, upcoming and dismissible Asikon updates.
- [x] Today uses the student's configured timezone; due/continued/completed check-ins have distinct labels.
- [x] Home data uses one bounded summary RPC; older detail records load explicitly in batches of 200.
- [x] Account changes discard in-memory records; authenticated data is never service-worker cached.
- [x] UI/navigation tests and build-output verification passed locally.
- [ ] Measure mobile LCP/CLS/INP on representative devices and connections. Targets: LCP <=2.5s, CLS <=0.1, INP <=200ms; these are targets, not measured results.
- [ ] Verify hosted email confirmation/reset and two real accounts across devices.

## Android voice first
- [x] Dedicated Android application uses current Asikon web app and the same Supabase account.
- [x] Free full-screen Android voice call uses the native `SpeechRecognizer`/`TextToSpeech` bridge and authenticated Cloudflare `/api/voice-turn` endpoint with Gemini → Groq → verified Workers AI fallback; saved consent and granted microphone permission start subsequent calls directly.
- [x] Voice input and AI follow-ups are opt-in; the per-student consent is saved and revocable, the disclosure names the Gemini free-tier data-use caveat, and typed fallback remains available.
- [x] Opt-in invitation preferences; daily local scheduling in the profile timezone; Answer/Decline, reboot and timezone rescheduling; sign-out/pause cancel local invitations.
- [x] Free turn-based voice call reuses the authenticated guided-call start and per-turn quota RPCs; no OpenAI Realtime key or paid voice endpoint is required.
- [x] Free Android voice call enforces a 15-minute maximum, requests a final reflection with one minute remaining, and stops native speech when ended or the app is backgrounded; a native watchdog is an additional safety stop.
- [x] Only student-approved summaries persist; Asikon does not record or store raw audio or full transcripts. The device speech service processes microphone audio; only transcript text is sent to free AI providers under their respective terms.
- [ ] Build and signature-verify the updated APK with the new native call permission/TTS bridge. This remains a development-signed test artifact, not a Play Store release.
- [ ] Physical Android testing: lock screen, exact/inexact alarms, permission denial, reboot, timezone/DST, force-stop and battery restrictions.
- [ ] Physical-device 15-minute session, Bangla/English audio, disconnects, summary review and next-day continuity.
- [ ] Verify background interruption behavior. This version requires an active foreground app during conversation; it does not promise ongoing background audio or PSTN calls.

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
