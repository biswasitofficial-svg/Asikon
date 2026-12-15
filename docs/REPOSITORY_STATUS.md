# Asikon — repository audit and implementation status

**Audit date:** 2026-12-15  
**Current main:** `3080a5dd6cc234c8b35e0806516d53d1b353f84e`  
**Initial audit baseline:** `0135bad30c8cb82996de7fef465bb2acc2ddd7c5`  
**Report branch:** `chore/repository-status-final`  
**GitHub report PR:** [#66](https://github.com/biswasitofficial-svg/Asikon/pull/66)

This is the Phase 0 · Task 0.1 audit. It is a report-only change. No application code, database schema, production configuration or learner records were changed.

## 1. Current repository baseline

- The repository's current `main` commit is `3080a5d` (2026-12-15).
- Main-branch GitHub Actions run [49548487630](https://github.com/biswasitofficial-svg/Asikon/actions/runs/49548487630) passed the full npm test suite, production build/output verification, syntax checks, routing/cache regression, production startup and Playwright Chromium browser tests.
- Cloudflare deployment run [49548487508](https://github.com/biswasitofficial-svg/Asikon/actions/runs/49548487508) successfully published commit `3080a5d` to `https://asikon.asikon.workers.dev`. Its post-deploy smoke test confirmed the exact release commit, HTML shell, JavaScript bundle and public Supabase configuration, with no server-side secret fields exposed.
- The student application is deployed on Cloudflare; the separate public landing page remains on Vercel.
- The current local Windows working-tree status cannot be read through GitHub. Do not assume the user's local folder is clean or discard local changes.
- The in-repository product specification is `docs/SELF_LEARNING_PLATFORM_MASTER_PROMPT.md`; the active engineering instructions are `AGENTS.md`; the architecture, app and deployment guides are `docs/README.md`, `docs/STUDENT_APP.md` and `docs/DEPLOYMENT.md`. The full historical development record is `DEVELOPMENT_LOG.md`.
- The separate seven-hour demo plan is the owner-provided `Asikon_7_Hour_Demo_Build_Plan_BN.pdf`. Its gate order is course selection → Today task → server-scored MCQ/evidence → voice viva → confirmed oral answer → feedback → one next-day homework task → reload and second-run verification.

## 2. Pull request inventory

There are **64 PRs**: **43 merged**, **12 closed without merge**, and **9 currently open**. PR #65 added remote Chromium browser checks and a post-deployment production smoke test; it passed CI, merged, and deployed successfully. The seven open feature PR heads have successful checks. PR #64 is a superseded report branch and remains open under the owner's no-close rule; PR #66 is the current reconciled report PR. All seven feature PR heads have successful GitHub Actions/Cloudflare preview checks. The latest documentation-only PR #64 commit has successful app-and-research and Vercel preview checks; no Cloudflare runtime change is included. A green CI result does not remove merge conflicts or prove real-device/runtime acceptance.

| PR | Branch → base | GitHub merge state | CI | Meaningful overlap | Recommendation |
|---|---|---|---|---|---|
| [#33](https://github.com/biswasitofficial-svg/Asikon/pull/33) | `fix/asikon-mobile-qa-20261211` → `main` | Dirty / not mergeable | Passed | #58 shares three UI/navigation/voice test files | Keep open. Its source paths are pre-separation (`docs/src/*`); port only still-needed swipe/composer/mobile fixes to `docs/student-app/src/*` with regression tests. Do not merge the stale patch directly. |
| [#51](https://github.com/biswasitofficial-svg/Asikon/pull/51) | `feature/course-catalog-v2` → `main` | Dirty / not mergeable | Passed | #59 shares `main.js`, `cloud.js`, `course-catalog.js` and catalog UI tests; #58/#56 also touch shared app/runtime files | Keep open. Resolve against current main and verify the additive migration, canonical course mapping, redirects, archived legacy rows and enrollment preservation in an isolated test database before any production decision. |
| [#52](https://github.com/biswasitofficial-svg/Asikon/pull/52) | `feature/android-study-call-v2` → `main` | Dirty / not mergeable | Passed, including Android build | #58 shares Android MainActivity, build script and Android workflow; #56 also touches Android build/origin files | Keep open but defer. It adds scheduled incoming-call/full-screen activity and a microphone foreground service. Those are not required for the seven-hour foreground demo. |
| [#56](https://github.com/biswasitofficial-svg/Asikon/pull/56) | `infra/cloudflare-single-host` → `main` | Dirty / not mergeable | Passed | Broad overlap with #58; Android/Worker overlap with #52 and #63 | Keep open but defer domain cutover. Confirm the exact domain spelling and owner-approved cutover plan first. Preserve the existing Vercel landing URL and Cloudflare `workers.dev` app URL meanwhile. |
| [#58](https://github.com/biswasitofficial-svg/Asikon/pull/58) | `feat/free-native-voice-call` → `main` | Dirty / not mergeable | Passed, including Android APK build | #52/#56 share Android, Worker, config and test files; #33 shares regression-test files | Keep as the free turn-based Android voice candidate. Reconcile overlaps before merging and complete physical-device tests for Bangla/English, consent, permission denial, speaker routing, interruption, 15-minute limit and saved review. It uses Android SpeechRecognizer/TextToSpeech, not local faster-whisper. |
| [#59](https://github.com/biswasitofficial-svg/Asikon/pull/59) | `feature/asikon-learning-loop-ui` → `feature/course-catalog-v2` (#51) | Clean against its PR #51 base; not based on main | Passed | #51 shares its catalog/data/UI files; #58 shares `main.js` and app styles | Keep open and dependent on #51. Rebase/reconcile only after the catalog decision. Its own description defers diagnostic scoring, evidence-based mastery, adaptive next-day generation and a course-scoped 15-minute check-in. Its migration is not production-applied. |
| [#63](https://github.com/biswasitofficial-svg/Asikon/pull/63) | `fix/phase-1-1-tutor-save` → `main` | Clean / mergeable | Passed | #56/#58 share Worker/test files | Review candidate, not released. The owner-authorized migration `20261215103641` is already applied and verified on production; **never replay it**. The Worker change has a preview, but authenticated live AI reply/persistence verification remains outstanding. No merge or production deployment is authorized by this audit. |
| [#64](https://github.com/biswasitofficial-svg/Asikon/pull/64) | `chore/repository-status-reconciliation` → `main` | Dirty / stale | Earlier checks passed | Superseded by #66 | Keep open only to honor the owner's no-close rule; do not merge this stale branch. |
| [#66](https://github.com/biswasitofficial-svg/Asikon/pull/66) | `chore/repository-status-final` → `main` | Clean / mergeable after CI | Pending | Report-only | Current reconciled repository and production status report. |

### Overlap clusters

- **Catalog:** #51 ↔ #59. #59 is explicitly based on #51, so it must not be treated as independently merge-ready to main.
- **Android voice:** #52 ↔ #58. Both change Android call integration; #58 is the free turn-based speech candidate, while #52 adds the optional incoming-call/foreground-service layer.
- **Domain/runtime:** #56 ↔ #58, and #56 also overlaps #63 in Worker code/tests. These branches must be reconciled rather than merged independently.
- **Mobile UI:** #33's tests overlap #58, but its implementation targets the old pre-separation source tree.
- All feature PRs update `DEVELOPMENT_LOG.md`; do not resolve that common-file overlap by discarding another PR's history.

**PR handling correction:** #33 and #52 were reopened on 2026-12-15 after an earlier audit had closed them. This restores the owner's explicit rule: do not close PRs as part of this workflow. They remain open and deferred; no PR is being merged or deleted.

## 3. Merged and historical work

The 43 merged PRs provide the existing student workspace/authentication foundation, navigation and chat, Home/Dashboard/Profile, separate Cloudflare student app and Vercel landing source, catalog foundation and Learning UI, AI provider fallback, consent-gated free voice-turn endpoint, featured pilot course, course detail and free enrollment-to-Library flow. PR #65 adds GitHub-hosted Playwright Chromium tests and a live Cloudflare post-deploy verifier; its production deployment and release smoke check passed.

The 12 already-closed, unmerged PRs remain in GitHub history. Do not delete their branches or remove code solely because a PR is old. Reuse a historical patch only after checking the current source paths, tests, build allow-list, deployment boundary and research references.

## 4. Issue inventory

- [Issue #1](https://github.com/biswasitofficial-svg/Asikon/issues/1) remains open as the production-readiness umbrella. Its remaining scope includes live account/authentication checks, two-account isolation, adaptive learning, accessibility/performance, privacy/operational release review and real-student research validation.
- [Issue #29](https://github.com/biswasitofficial-svg/Asikon/issues/29) is closed as completed for Phase 0 audit and the additive catalog foundation only. This does not complete roadmap, mentorship, assessment/project, certificate or catalog-population phases.

## 5. Seven-hour demo — actual implementation gap

### Intended acceptance path

`Login → course selection/enrollment → Today task → MCQ → topic evidence → voice viva → confirmed answer → feedback → exactly one next-day homework task → reload → repeat with a different oral answer`.

The same authenticated student, selected course, topic and Asia/Dhaka study date must remain connected throughout.

### What is already present on main

- Course catalog/category/course-detail UI and free published-course enrollment-to-Library navigation.
- Existing personal-topic MCQ submission and server-side scoring through the existing Asikon practice RPCs.
- Guided check-in UI in `docs/student-app/src/pilot-call.js`, free authenticated `POST /api/voice-turn`, explicit consent and Android SpeechRecognizer/TextToSpeech support.
- Review persistence: `asikon_save_guided_review` saves an approved note and can create one idempotent next-day task using the call ID and the student's timezone.
- Existing CI includes catalog, practice/database, voice-turn, guided-call and startup regression suites.

### Blocking integration gaps

1. **Catalog topic and practice topic are separate models.** `docs/student-app/src/main.js` selects `currentTopic()` from the learner's personal `data.topics`; `openPilotDialog()` passes that personal topic ID and its `practice_key` to `bindPilot()`. Public `course_topics` from the catalog are loaded separately. The current viva therefore does not automatically use the topic from the course the learner just enrolled in.
2. **The current practice bank is not a course-scoped public-catalog assessment bank.** The existing practice submit RPC expects the student's personal topic. A server-validated, owner/course/topic mapping is needed before a public catalog topic can safely reuse the MCQ evidence path.
3. **The guided review's next task is not yet outcome-adaptive.** `asikon_save_guided_review` stores the learner-approved `p_task` for the next day; it does not derive the task from a verified `correct / partial / incorrect / uncertain` oral rubric.
4. **Voice implementations are split.** Main currently contains a WebRTC/OpenAI Realtime `VoiceCheckin` and a separate free turn-based `pilot-call.js` path. PR #58 proposes consolidating around the free Android speech path. The seven-hour plan's local faster-whisper CPU INT8 adapter is not present in the current main app.
5. **The production catalog currently has no enrollment-enabled course.** A read-only production query found 124 public courses, all `planned`, and zero `published`. `fundamentals-of-computer-engineering` is planned with zero course topics; `programming-fundamentals` is planned with three topics. The catalog UI correctly disables enrollment for planned courses. The `Python Foundations`/`student-a` fixture in `tests/course_catalog_ui.test.mjs` is test data, not a live course or account, and has no viva assessment attached.
6. **Physical-device and real-account evidence is missing.** CI cannot prove microphone behavior, Bangla speech recognition, provider connectivity, real Supabase persistence or second-account isolation on a phone.

### Proposed isolated demo fixture (not created)

- Course: **Fundamentals of Computer Engineering** (existing pilot course identity; seed and verify it in an isolated test/preview environment first. Do not publish unfinished curriculum to production).
- Test student: **`student-a`** (synthetic test identity only; not a real account).
- Topic: **Binary Number Systems** (test-only topic).
- Use a test-only MCQ and two reviewed viva prompts; never seed them into production or label fixtures as live voice.
- Voice result must be explicitly labelled **PASS**, **ASSISTED DEMO** or **BLOCKED**. If only a typed/fixture transcript is available, it is not a live-voice pass.

## 6. Codebase organization findings

- Production student browser entry: `docs/student-app/src/main.js` (3,037 lines at this audit); Cloudflare Worker: `docs/student-app/worker.mjs`.
- Public landing source: `docs/landing-page/`; shared Node 22 build/test tooling: `docs/`; database migrations: `supabase/migrations/`.
- The student app, landing page, research workspace and `pilot/` Android research system are separate boundaries. Keep them separate.
- Root `docs/api/` and student-app API/lib adapters support Vercel compatibility; do not delete because Cloudflare does not call them.
- Legacy/local-demo files are excluded from the production build or referenced by regression/research tests. Do not remove until a reference/build/test/research scan proves they are unused.
- `main.js` is large and should eventually be split by responsibility, but only after the course→MCQ→voice→homework path is stable and each extraction has regression coverage.
- Preserve Python research, model artifacts, evaluation evidence, datasets/licences, thesis, figures, presentations and study protocol. Benchmark outputs are not real-student outcomes.

## 7. Safe execution order

1. Remote CI and deployment smoke automation is complete. Do not ask the owner to run local commands; local uncommitted files cannot be inspected remotely, so keep all work confined to explicit GitHub branches and preserve production/main.
2. Reconcile the #63 tutor-save change and verify it with an authenticated test account; do not replay its production migration.
3. Verify #51's catalog migration and canonical data preservation in a local/test database; then reconcile #59 on the correct base.
4. Build the demo's course-topic → MCQ evidence → viva rubric → adaptive homework link using the existing schema/routes where possible; add only the smallest additive test-backed change.
5. Reconcile #58 for the free turn-based voice demo and test on a physical Android device. Keep #52 optional/deferred.
6. Port only relevant #33 mobile fixes to current source paths. Keep #56 deferred until domain confirmation.
7. After the core flow passes, modularize `main.js` and review genuinely unused files with tests/build/research evidence.

## 8. Safety and current gate

- PR #65 was merged only after all required checks passed. Cloudflare production deployment then succeeded, and the live smoke check verified release identity, app shell, bundle and public config. No production database migration, secret change, branch deletion or bulk source cleanup was performed.
- The owner does not run local commands; CI is now the authoritative automated build/test path. GitHub still cannot reveal uncommitted changes on the owner's PC, so no local working-tree state is claimed.
- The physical-device voice failure cause remains unconfirmed. PR #63 documents two reproducible persistence edge cases (late completion after expiry and Unicode-safe response/storage mismatch); its targeted tests passed, but the authenticated live test remains pending.
- Remaining release gates: publish and populate a reviewed demo course in an isolated test/preview environment; connect a cloud browser for authenticated account/course/voice testing; verify Bangla/English speech and saved homework on a physical Android device. The production course catalog has no published course yet.
