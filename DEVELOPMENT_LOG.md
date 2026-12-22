## 2026-12-22 04:15 UTC / 2026-12-22 10:15 Asia/Dhaka — Real-world model audit, input-validation fix and research site update

- User asked to test models, assess real-life usefulness, and update the existing website. Added [audit script](research/scripts/real_world_audit.py), [aggregate results](research/evaluation/real_world_audit.json), [full report](research/evaluation/real_world_audit.md), and [audit tests](research/tests/test_real_world_audit.py). StudyChat nested CV replay matched byte-for-byte; original OULAD historical temporal LR replay matched all fields at tolerance 1e-10. No new holdout tuning or CoMTA access. StudyChat historical 6/6 low-score rows missed; BKT 54.17% accuracy vs 57.69% majority-correct; 24/24 exact synthetic CS labels, 24/24 paraphrases abstained, 12 ambiguous + 12 override cases abstained. No learning impact or production readiness demonstrated.
- Fixed impossible click/activity inputs in [research demo](research/web-demo/risk.mjs) and [legacy demo](research/web-demo/demo.js); 10,655,280 OULAD VLE records had positive clicks. Six of 48 parity vectors are rejected as invalid at input boundary; numerical parity preserved. Updated input messages and regression tests; no production student-app modifications.
- Updated [public evidence loader](research/public/latest-evidence.mjs), [existing tabs](research/public/landing-tabs.mjs), [status](research/public/status.json) and [hub test](tests/research_hub.test.mjs). Stats show new nested CV, accuracy baseline, confusion/alert burden, synthetic stress and no-go; Code links new scripts/tests; Reports publishes aggregate files only. Original landing source unchanged.
- Verification: `OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 PYTHONPATH=research python -m unittest discover -s research/tests -p 'test_*.py' -v` ran 28: 27 passed, 1 blocked by missing private legacy kt_split.csv (also requires private risk CSVs). `npm --prefix docs run test:research` passed 48×3 parity (max 1.704e-7), legacy 48 LR cases, workspace and hub; revised hub assertions passed `npm --prefix docs run test:research-workspace`. `npm --prefix docs run test:vercel` verified 49 required assets and 10/10 routing checks. Local Playwright launch blocked: Chromium executable unavailable. Actual deployment/live verification follows. No new dataset, no raw learner export, no model promotion or physical-phone trial.

## 2026-12-22 03:50 UTC / 2026-12-22 09:50 Asia/Dhaka — StudyChat nested grouped CV and regularized feature selection

- User asked to continue the research optimization. Added [nested CV code](research/scripts/studychat_grouped_cv.py), [tests](research/tests/test_studychat_grouped_cv.py), [aggregate results](research/evaluation/studychat_grouped_cv.json), and [analysis](research/evaluation/studychat_grouped_cv.md). Restricted the [existing feature loader](research/scripts/prefix_feature_audit.py) with an explicit development-partition allowlist; calibration and historical holdout not modeled here. No new data, CoMTA access, student-level rows or production UI edits.
- Ran `OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 python research/scripts/studychat_grouped_cv.py StudyChat.zip research/evaluation/studychat_grouped_cv.json` against the verified dataset. Exit 0. 409 rows, 109 students, 15 positive rows and 14 positive students. Three repeats of three outer / two inner student-grouped folds; feature families and C tuned only in inner folds. Mean fold AP score-only 0.1509, prefix-only 0.0951, hybrid 0.0803, assignment position 0.0888. Paired fixed-OOF intervals include zero; no model promoted.
- Verification: `OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 python -m unittest discover -s research/tests -p test_studychat_grouped_cv.py -v` 4/4 passed after correcting synthetic latest-score range, existing `test_prefix_feature_audit.py` 4/4 passed; `python -m py_compile research/scripts/{prefix_feature_audit,studychat_grouped_cv}.py` exit 0. Retrospective target and lack of verified grade-release chronology remain limiting. Next: OULAD cutoff-specific behavioral engineering before pooled comparison.

## 2026-12-22 02:33 UTC / 2026-12-22 08:33 Asia/Dhaka — Research Phase 1–2: split audit and conversation-prefix ablation

- User requested starting the improved thesis plan with StudyChat and OULAD, retaining CoMTA evaluation only and no new dataset. Added [prefix feature audit](research/scripts/prefix_feature_audit.py), [unit tests](research/tests/test_prefix_feature_audit.py), [aggregate results](research/evaluation/prefix_feature_audit.json), and [checkpoint](research/evaluation/prefix_feature_audit.md). Source ZIP hashes match locked manifest. No learner IDs or raw records committed.
- Verified fixed StudyChat 88/26/26/35 split and OULAD global 14,392/4,318/4,318/5,757 split. Historical 2014J identities overlap the shared split; previous holdout results are not a fresh independent test. No new held-out predictions. CoMTA untouched.
- Ran `OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 python research/scripts/prefix_feature_audit.py StudyChat.zip OULAD.zip research/evaluation/prefix_feature_audit.json` with the supplied archive paths; initial failure on literal '?' OULAD registration fields fixed with explicit missing-value parsing; final exit 0. Development 510 rows; validation only 3 positives. LR validation AUC score-only 0.706, chat-prefix 0.285, hybrid 0.322. No improvement claimed; calibration alert burden prohibitive. Missing verified submission/grade-release chronology remains limiting.
- Verification: `OPENBLAS_NUM_THREADS=1 python -m unittest discover -s research/tests -p test_prefix_feature_audit.py -v` passed 4/4; `python -m py_compile research/scripts/prefix_feature_audit.py` exit 0. No production/landing UI edits or new model promotion. Next: grouped development ablation with fewer predictors and OULAD time-window feature engineering.

## 2026-12-21 18:58 UTC / 2026-12-22 00:58 Asia/Dhaka — Verify public release and correct historical row-count rendering
- Vercel reported success for [initial landing update](https://github.com/biswasitofficial-svg/Asikon/commit/131c7c29852039789ad67271d102607efb6a56c0). Live browser confirmed the eight tabs, Code source excerpt and Statistic results. Found a display defect: historical assessment counts were overwritten by the metrics-row array, rendering NaN.
- [Evidence loader](research/public/latest-evidence.mjs) now preserves assessmentRows separately; [renderer](research/public/landing-tabs.mjs) rejects nonnumeric aggregate displays; [hub regression](tests/research_hub.test.mjs) checks both counts and rejects NaN. Correct historical sample sizes: StudyChat 175 rows and OULAD 6,064 rows.
- Local `npm --prefix docs run test:research-workspace` passed both hub tests and workspace checks. `npm --prefix docs run test:vercel` passed all 10 routing tests and the 49-asset output verifier. No changes to underlying research data or the original landing source. Re-deployment and live verification follow this change; physical mobile verification remains outstanding.

## 2026-12-21 18:56 UTC / 2026-12-22 00:56 Asia/Dhaka — Public research Code and Statistic tabs
- Added two tabs to the existing bilingual Vercel research landing. [Research tab renderer](research/public/landing-tabs.mjs), [evidence loader](research/public/latest-evidence.mjs) and [build](research/public/build.mjs) now read aggregate StudyChat audit, shared historical holdouts, development-only calibration, CoMTA evaluation and course sensitivity report. Code links target committed research files and display a literal threshold-selection excerpt. The original landing source, logo, theme and student-app source remain unchanged. Research tab width alone is expanded for eight tabs.
- Updated [public milestones](research/public/status.json), [run status](research/evaluation/Run_Status.md), [submission checklist](research/research_protocol/SUBMISSION_CHECKLIST.md) and [regression tests](tests/research_hub.test.mjs). Public downloads are an explicit aggregate-only allowlist. Historical holdout and development results are separated; no claim of independent validation or achieved learning impact. Earlier PDF export marked stale.
- Local verification from repository root: `npm --prefix docs run test:vercel` passed 10 routing tests and production verifier (49 assets); `npm --prefix docs run test:research-workspace` passed workspace checks and 2 hub tests, including all 8 tabs, source excerpt, exact counts and both languages; `npm --prefix docs run test:landing-header` passed 9 tests. Original landing Git blob verified unchanged. Attempt to launch local Chromium failed because the installed launcher has no browser binary. Physical mobile rendering and production rollout not verified at the time of this entry. No model training, new research results or private records added.

## 2026-12-21 18:34 UTC / 2026-12-22 00:34 Asia/Dhaka — Development-only calibration and risk thresholds
- Added [shared calibration experiment](research/scripts/calibration_experiment.py), [temporal risk calibration](research/scripts/temporal_calibration.py), [tests](research/tests/test_calibration_experiment.py), [protocol](research/research_protocol/calibration_protocol.md), and [summary](research/evaluation/calibration_summary.md) with aggregate reliability bins, three threshold policies and fold details. Updated thesis and checklist.
- Executed both Python scripts on the verified private ZIPs with OPENBLAS_NUM_THREADS=2 OMP_NUM_THREADS=2, and four calibration regression tests passed. Shared original holdout was excluded; 2014 outcome data excluded from temporal calibration; group disjointness and pooled row coverage asserted. HGB raw day 14/28 AUC 0.670/0.702, recall-target 75.3%/74.7%; isotonic recall 81.6%/81.1% with more false alerts. StudyChat imbalance unresolved. No new external test or production release. Earlier results retained; no personal records or IDs committed.

## 2026-12-21 18:28 UTC / 2026-12-22 00:28 Asia/Dhaka — Controlled CS conversational evidence prototype
- Added [controlled response and BKT engine](research/src/conversational_kt.py), [tests](research/tests/test_conversational_kt.py), [protocol](research/research_protocol/conversational_evidence_protocol.md), blank private-study annotation template and [aggregate synthetic scenario](research/evaluation/conversational_prototype.json). Updated Markdown thesis/checklist.
- Ran `python -m unittest discover -s tests -v` in isolated working copy containing existing kt/common modules: 8/8 passed, including prior BKT parity. Ran `printf 'LIFO\\n২\\nLIFO\\n১\\nquit\\n' | python -m src.conversational_kt` successfully. No model fitting, new CoMTA evaluation, real student records, physical UI verification or production deployment. Open-ended semantics and mastery calibration remain unvalidated; old experiments unchanged.

## 2026-12-21 18:08 UTC / 2026-12-22 00:08 Asia/Dhaka — Shared assessment prediction and thesis revision
- Trained StudyChat-only, OULAD-only and equal-domain pooled models from shared assignment score features. Added [script](research/scripts/shared_experiment.py), [protocol](research/research_protocol/shared_assessment_protocol.md), [development selection](research/evaluation/shared_development.json), [aggregate results](research/evaluation/shared_results.json) and [manifest](research/evaluation/shared_manifest.json).
- Local commands passed: `python shared_experiment.py StudyChat.zip <OULAD ZIP> shared_development.json` and `python shared_experiment.py StudyChat.zip <OULAD ZIP> shared_results.json --stage shared_development.json` (OPENBLAS_NUM_THREADS=2 OMP_NUM_THREADS=2). Two source ZIP hashes checked. Student split assertions and frozen selection equality passed. 1,000 group-bootstrap resamples requested; skipped one single-class draw for each StudyChat interval. No raw records committed. OULAD-only holdout AUC 0.855; combined 0.850. All primary policies miss six StudyChat positives. CoMTA fixed baseline unchanged.
- Updated [thesis](research/thesis/Thesis_Draft.md) and [checklist](research/research_protocol/SUBMISSION_CHECKLIST.md). Remaining limitations: grade-release timestamps, concept annotations, probability calibration, external student testing and teacher study; editable export/slide synchronization and production deployment not done. Original title/UI unchanged.

## 2026-12-21 17:43 UTC / 2026-12-21 23:43 Asia/Dhaka — StudyChat linkage
- Resolved apparent truncation with the full private archive. Added [audit](research/scripts/studychat.py), [aggregate output](research/evaluation/studychat_audit.json) and [protocol](research/data/studychat/README.md).
- Local verification: `python studychat.py StudyChat.zip > audit.json` passed both ZIP CRC checks and split disjointness. Linked 175 of 181 score records. Reserved 35 IDs. No model, deployment or exam timing validation.

## 2026-12-21 08:28 UTC / 2026-12-21 14:28 Asia/Dhaka — Two-day evidence release
- Address future enrollment selection in the original day-14 comparison with a separate cutoff-specific temporal test. Added research/src/impact_audit.py, research/evaluation/temporal_audit.json and Run_Status.md study plan. Display aggregate missed cases, false alerts and uncertainty in the existing Validation tab via research/public/build.mjs and landing-tabs.mjs. Student app and original metrics unchanged.
- From research, python -m src.datasets verified both hashes. In isolated copy python -m src.kt and python -m src.risk reproduced both metrics CSVs and run manifests byte for byte (diff -q). python -m src.impact_audit produced AUC 0.660 and 0.674. python -m unittest discover -s tests -p test_impact_audit.py passed 2 cutoff tests. From docs, npm run test:vercel passed 10 and npm run test:research-workspace passed including tests/research_hub.test.mjs. No prospective trial, teacher reviews or physical device verification. Local checks before publication.

## 2026-12-21 05:54 UTC / 2026-12-21 11:54 Asia/Dhaka — Make research tabs fully visible on desktop
- Verified PR #99 merge 43b6eb4b932f62197443437bf80d0025e5b29341: Vercel production success, HTTP 200, correct revision, actual logo and 6 tabs rendered in Chrome; live KT and risk tabs displayed canonical metrics. Screenshot showed final tab partly clipped on desktop.
- Expand only the tab bar max-width to 740px and show a thin horizontal scrollbar when needed on narrow screens. Original hero, header, logo, theme, and panels unchanged. Local npm run test:vercel (10 passed; 49 files) and npm run test:research-workspace passed. Physical mobile check outstanding. No new scientific validation.

## 2026-12-21 05:52 UTC / 2026-12-21 11:52 Asia/Dhaka — Restore original landing with research tabs
- Owner requested the original presentation and actual Asikon brand, not a replacement dashboard. The Vercel root now augments the original bilingual landing template with six research tabs using its existing theme and logo assets. The original section markup is preserved apart from removing obsolete MathDial wording. Original /project.html remains unchanged. No student app, backend, datasets or benchmark results changed.
- Additive tab generator in research/public/landing-tabs.mjs uses approved aggregate research snapshot; research/public/build.mjs now reads the original source instead of the replaced dashboard. Tabs support keyboard navigation, language toggle and report links. Updated research/README.md and tests/research_hub.test.mjs.
- Local verification: cd docs && npm test passed all groups; npm run test:vercel passed 10 tests and verified 49 files; npm run test:research-workspace passed (9-view research workspace and one rendered JSDOM test including 6 tabs, logo home, keyboard, canonical metrics and original content). git diff --check clean. No real mobile/desktop visual or new scientific validation performed. Production verification follows publication.

## 2026-12-21 05:23 UTC / 2026-12-21 11:23 Asia/Dhaka — Independent research hub and Vercel overview
- Owner confirmed CoMTA-only Track A; MathDial removed. Consolidated datasets/license, evaluation, models, Python pipeline, manuscript, figures, protocols and research demos into `research/`. Preserved the independent pilot and adapted its imports/Docker build. Student app source, account flows, APK and Supabase migrations are not modified.
- Vercel root now builds a responsive tabbed research paper overview from the committed aggregate CSV/run manifests and reviewed milestone JSON. Legacy project landing preserved at /project.html; /student, /research.html and APK routes stay compatible. Public snapshot build validates sample counts, numerical ranges and duplicate risk runs; no raw datasets, row-level predictions, student records or raw training artifacts are copied into the new report directory.
- Local verification: `cd docs && npm ci --no-audit --no-fund`, `npm test` passed all groups, `npm run build && npm run verify:build` passed (36 required files), `npm run test:vercel` passed (10 tests, 49 files), research hub JSDOM tab/keyboard/data tests and 48 model parity cases passed. No new experiment or teacher audit conducted. Actual Chromium unavailable in the executor; live production status must be verified after Git publication.
- Paths: research/, docs/build.mjs, docs/verify-build.mjs, docs/vercel.json, docs/package.json, tests/, pilot/Dockerfile, pilot/server.py, README.md, AGENTS.md, .gitignore, .dockerignore and CI workflow.

## 2026-12-19 02:47 UTC / 2026-12-19 08:47 Asia/Dhaka — Reference-style Settings and quiet Chat typing focus
- Settings uses compact rounded groups with short rows and a floating pill search. Account opens separately with the current learner's own avatar, name, email and profile actions; editors remain on demand and return to Account. No reference account data or unsupported options were copied.
- Focusing Chat text leaves its resting gray border unchanged and draws no typing outline. Center the “Message Asikon” placeholder when empty while keeping typed text start-aligned. The caret, control focus, Send, composer and model selection remain unchanged.
- Changed `docs/student-app/src/main.js`, `docs/student-app/phase1.css`, `tests/phase1-ui.test.mjs`, and `tests/student_app_browser_smoke.py`. Local 44 UI tests, navigation, production build and output verification passed. Browser CI covers both mobile widths, Account → editor → Back, and composer focus. No native APK, auth or backend changes.

## 2026-12-19 02:39 UTC / 2026-12-19 08:39 Asia/Dhaka — Contain horizontal scrolling within mobile sections
- Prevent the student document from panning sideways at phone widths, constrain wide content, and keep long text and media within their columns. Remove the Profile cover's forced 100vw bleed.
- Keep existing course/resource carousels, tabs, code/table scroll regions and the Chat side drawer independently usable. No global touch or zoom lock.
- Changed `docs/student-app/phase1.css` and expanded `tests/student_app_browser_smoke.py` with a synthetic account fixture in `tests/fixtures/student_mobile_bundle.mjs`. The test visits all signed-in routes at 320px and 390px, with a long profile value and chat message, and checks the carousel/drawer separately. Fixture bundle and Python test syntax checked locally; full browser run is a CI gate.

## 2026-12-19 02:38 UTC / 2026-12-19 08:38 Asia/Dhaka — Keep rounded Settings boxes with smaller outer gutters
- The previous mobile Settings layout flattened the cards. Restore the rounded, padded Settings boxes and row spacing, while retaining the narrow outside gutter and avoiding a second group surface behind each box.
- Keep the tap-to-open Settings editors and all existing routes and controls. No app JavaScript, backend or APK changes.
- Changed `docs/student-app/phase1.css` and `tests/student_app_browser_smoke.py`. Local navigation tests, production build and output checks passed. Chromium CI checks roundness, inside padding and phone width at 320px and 390px.

## 2026-12-19 02:35 UTC / 2026-12-19 08:35 Asia/Dhaka — Full-width, menu-first Settings
- Remove the extra category panels and duplicate side gutters. Keep the Settings index as a flat, nearly full-width list on mobile.
- Personal details, profile/cover photos, social links, Daily Call, data controls and Chat usage are separate on-demand editors. Email, password and other sessions start collapsed in Account security. Existing saving, sign-out, backup, MFA and confirmations remain unchanged.
- Changed `docs/student-app/src/main.js`, `docs/student-app/phase1.css`, `tests/phase1-ui.test.mjs` and `tests/student_app_browser_smoke.py`. `cd docs && npm run test:ui` passed (44), including open-one-editor, account-security changes, avatar and backup flows.

## 2026-12-19 02:33 UTC / 2026-12-19 08:33 Asia/Dhaka — Dock Chat just above Android keyboard
- The user's Android screenshot showed the composer stranded high above the IME. Compare the visual viewport's bottom with a fixed reference next to the Chat composer so Android/WebView resize is not counted twice. React to viewport scroll, resize and focus changes, keep Plus/Send from making the dock jump while the IME is visible, and restore navigation when the IME closes.
- Align input and placeholder start with the reference, retain existing Chat model and mic/send behavior. No native APK, account or backend changes.
- Paths: `docs/student-app/src/main.js`, `docs/student-app/phase1.css`, `tests/phase1-ui.test.mjs` and `tests/student_app_browser_smoke.py`. Locally verified `cd docs && npm run test:ui` (44), `npm run build`, `npm run verify:build`, and `npm run test:production-startup` (8). Chromium CI additionally verifies the 8px gap using both viewport geometries; a physical Android IME still needs user verification.

## 2026-12-19 02:28 UTC / 2026-12-19 08:28 Asia/Dhaka — Screenshot-matched Chat composer

- Make the Chat input a single rounded charcoal pill with white plus and microphone controls, a centered placeholder, and a transparent field. Keep the blue focus/send accent, actual plus menu, model selection, keyboard handling and 44px targets. No GitHub indicator, Dot artwork or system call overlay is copied.
- Update `docs/student-app/phase1.css` and the 320/390px layout checks in `tests/student_app_browser_smoke.py`. Browser verification runs in GitHub CI.

## 2026-12-19 02:26 UTC / 2026-12-19 08:26 Asia/Dhaka — Branded loading wave and compact More cards

- A shared five-dot blue loading wave appears only during route fetches, AI chat waits and voice-call setup or answer processing. Existing status and error text remains readable without animation. System and in-app reduced-motion settings disable movement.
- More uses two-column charcoal cards on mobile with clear section headings and consistent rounded outline icons. Existing routes, permissions, account settings, and accessible control names are unchanged. Reference images informed the design; none were bundled or traced.
- Paths: `docs/student-app/src/loading-wave.js`, `main.js`, `pilot-call.js`, `docs/student-app/phase1.css`, and regression tests under `tests/`.
- Local checks: `cd docs && npm run test:ui` (44 passed), `npm run test:navigation`, `npm run build`, and `npm run verify:build` passed. Full suite and production startup (8 passed) also passed for the loader. Local Chromium could not launch; the real-browser loading-wave test is part of GitHub CI. No database, native APK or audio-provider changes.

## 2026-12-19 02:19 UTC / 2026-12-19 08:19 Asia/Dhaka — Explore product grid with a single featured pilot

- Show exactly one existing pilot course in Featured and the remaining catalog in Upcoming. Keep duplicate filtering, existing status and enrollment rules, search, filter dialog and course details. No catalog records were added, hidden by mutation, or deleted.
- Upcoming is a two-column product grid on phones and three columns on desktop. Tests use the existing pilot aliases and verify that only one becomes featured; Chromium fixture verifies two columns at 320/390px.

## 2026-12-19 02:18 UTC / 2026-12-19 08:18 Asia/Dhaka — Neutral blue-accent brand and compact Home actions

- The student app CSS uses ash/charcoal with gray section surfaces, preserving blue mainly for navigation emphasis, key actions, focus and progress. Hard-coded legacy green RGB/hex values were normalized with luminance preserved; course/user photographs remain intact.
- Home gets a smaller 44px profile control, a more compact Daily Call card, a blue glossy progress fill and task actions in one icon row. Scheduling opens only when requested, and each reschedule reads its own date field. Existing task data, call history and account scopes are unchanged.
- Regression checks cover absence of legacy green, compact Home actions, the model menu and quota display. No database, voice provider or APK changes.

## 2026-12-19 02:15 UTC / 08:15 Asia/Dhaka — Put Chat allowance details in Settings

- Only at 20% remaining or below does Chat show a small percentage warning; the fixed counts and reset details are shown in Settings → Chat usage.
- Use the existing account-scoped allowance and UTC reset. No change to quotas or provider behavior.

## 2026-12-19 02:14 UTC / 08:14 Asia/Dhaka — Put model selection in the Chat plus menu

- The composer is one row over the Chat canvas, with transparent text entry and the existing blue action/focus colors. The plus opens New Chat and the actual model selector without changing provider behavior or clearing a draft.
- Remove repetitive visible readiness and AI disclaimer copy. Preserve accessible advice, actionable errors, and the limit-reached message. Tests cover the collapsed menu and contained picker. No mobile binaries, student data or provider changes.

## 2026-12-18 18:17 UTC / 2026-12-19 00:17 Asia/Dhaka — Put plus beside the Chat field and connect the model selector

- The plus, text field, and shared mic/send control now occupy one row. The typing field has a brand-aligned dark blue surface, visible border, and keyboard focus ring. A labeled picker below it displays Auto and configured tutor models only.
- Auto keeps the existing cascade. An explicit selection is allow-listed before consuming a request; its provider is used without silently switching. Preferences are scoped to the signed-in user on the device. Existing quotas, signed-in checks, redaction, retry, Daily Call and provider configuration are retained; no new paid service or database changes.
- Covers provider pinning, rejected choices before quota, composer position, and submitting the selected model through Chat. Actual handset UI and production provider availability are not inferred from mocked tests.

## 2026-12-18 18:08 UTC / 2026-12-19 00:08 Asia/Dhaka — Simplify the Chat drawer

- Removed the repeated Home, Learning, Chat and More links. Main navigation remains in the bottom bar. The Chat drawer keeps mode switching, scrollable conversation history, New, Search and Settings.
- Use the app’s charcoal, blue, and muted text tokens throughout the drawer. Active states share the same blue; one scroll region and consistent focus affordances replace overlapping styles. Regression tests check the drawer no longer repeats bottom navigation.

## 2026-12-18 18:07 UTC / 2026-12-19 00:07 Asia/Dhaka — Simplify the Chat header and composer

- The Chat header shows only the white transparent mark, with an accessible Asikon label. The menu/call buttons and other app headers remain unchanged.
- Removed the visible warning icon, kept an assistive description and live error messages. The plus is left, model centered, and the mic/send controls share one right slot. Touch buttons stay 44 px at narrow widths.
- Added layout and DOM regressions. No voice, account data, APK or other route changes.

## 2026-12-18 18:01 UTC / 00:01 Asia/Dhaka — Compact Explore without creating catalog records

- The top Learning bar is full width, with no secondary category tabs. Explore shows one deduplicated course list, a transparent search field and a filter dialog. Compact course rows retain cover, title, level/language, rating and the existing detail/enrollment entry.
- Added a private Add course action using the existing learner-owned course flow. No seeds, public catalog records, enrollments or historical data were created or removed during this change. Repaired a malformed decimal in the filled Learning medal SVG.
- Course UI tests cover filtering, search, deduplication, enrollment and private additions; build coverage checks the repaired SVG and the browser fixture checks 320px/390px widths. Remote release verification remains separate.

## 2026-12-18 17:50 UTC / 23:50 Asia/Dhaka — Put call history and settings on a dedicated screen

- Home links to Call history without a duplicate settings button. The history screen reads the signed-in student's approved call reports in bounded batches and exposes call language, style, reminder testing and direct reminder-time settings. Existing data, historical reports and limits are retained.
- Home makes Today’s progress the first card after Daily Call, with a labeled count, percentage, contrast-checked bar and a separate footer link. Today’s tasks and upcoming tasks keep their previous layout.
- Added route, bounded query and navigation regression checks. No database migration, APK or voice-provider change. Production verification remains separate from testing on a physical handset.

## 2026-12-18 17:46 UTC / 23:46 Asia/Dhaka — White transparent header mark

- Apply a luminance filter to only the transparent logo in Home, Chat and the Chat drawer. This turns the mark white but leaves its original alpha and the header background intact. The blue app palette, asset, favicon and installed icons are unchanged.
- Key dark-backdrop contrast calculations pass; navigation regression covers the scoped filter. The release uses the standard application checks and exact-commit deployment verification.

## 2026-12-18 17:43 UTC / 23:43 Asia/Dhaka — Transparent Asikon mark in app headers

- Reused the original transparent PNG from inside the installed icon, leaving the original white icon tile and native/manifest assets unchanged. Home, Chat and the Chat drawer now use the mark with no painted backdrop. Build verification and the service worker include the new local asset.

## 2026-12-18 17:39 UTC / 23:39 Asia/Dhaka — Use the Asikon icon palette across the student app

- Sampled the primary #1234AA directly from the embedded artwork in the student app icon; used its #F7F7F7 off-white alongside tonal brand variants. The accent now covers student navigation, forms, Home, Explore, Library, Chat, voice, Profile, More and Settings without changing their behavior.
- Preserved uploaded artwork and semantic error, warning and hang-up states. The neutral dark canvas and native splash stay unchanged.
- WCAG contrast calculations for key tokens: primary 9.35:1, hover 6.70:1, accent text on dark card 8.59:1. Added regression checks in tests/student_navigation.test.mjs. Physical Android display not verified locally; no data or APK changes.

## 2026-12-18 16:49 UTC / 22:49 Asia/Dhaka — Name the course storefront Explore

- The Learning entry opens Explore directly. External open resources keep their own Resources tab; resource, eBook and video shelves get their own covers. Existing internal route and resource links remain valid.

## 2026-12-18 16:47 UTC / 22:47 Asia/Dhaka — Profile collections and the Explore storefront

- Keep the existing private social-style profile and add explicit Enrolled courses, Library and Downloads tabs. Library shows owned documents and bookmarked links independently of opt-in device copies. The Downloads picker saves user-selected PDF/MP4/WebM files to account-scoped on-device storage; it cannot enumerate device Downloads or sync those files to another device. Opening and removing a copy do not delete or upload the original.
- Explore has subject and course-shelf covers, named course-card actions, a detail-only catalog view and a bottom enrollment bar. Successful free enrollment animates to the Library button before opening Library, with a reduced-motion path. Paid checkout and unpublished availability remain unchanged.
- Files: student app profile/catalog rendering, styles, bounded record loading and offline store; tests cover the account flow, library details, enrollment and migration. The rollout must pass database, UI, build and production smoke checks. Device PDF playback and actual Android audio are not inferred from those checks.

## 2026-12-18 16:43 UTC / 22:43 Asia/Dhaka — Make Home the call-first dashboard

- Home now prioritizes Daily Call, then shows today's tasks, approved call reports, progress, upcoming work and teacher feedback. The old Dashboard deep links continue through inline Home sections; the Home and Chat call controls open the same call UI. Chat retains its left conversation drawer and normal composer.
- More contains unique secondary shortcuts, help and research. Account and data controls remain in Settings; profile data and history are unchanged.
- Frontend: student app main, core, cloud and CSS. The bounded cloud queries keep account scoping and read only existing approved review text and today's tasks. The additive Supabase migration keys new approved reviews by call ID and retains older date-keyed notes. It does not alter call limits, enrollment or provider configuration.
- Verified with `cd docs && npm test` plus focused Home/Chat UI and database coverage. Local build and asset verification passed. Not deployed; apply the new migration before publishing to obtain per-call reports. Physical Android playback and capture remain separate.

## 2026-12-18 15:21 UTC / 21:21 Asia/Dhaka — Temporary test-account live Bangla voice pilot

- Two distinct real CPU voice models generated valid MP3s for two new Bengali questions over private loopback HTTP, including through the Asikon Worker contract. This is not prerecorded tutor audio or Android system synthesis.
- A bounded, in-memory, authenticated Cloudflare relay provides outbound-only connectivity for the test CPU runner. Only the selected voice ID and question text leave Asikon for synthesis: no raw student audio, answers, credentials or persistent question/audio storage. The runner and Worker gate automatically expire. Same signed-in test account only; no Azure or paid speech service.
- The app plays returned audio for the exact displayed Bangla question and does not listen until it ends. Failure stops or falls back to the previous local voice; no other student accounts or APK changed. Polished Meenu/Nila touch controls passed 320×640 and 390×844 Chromium checks.
- Focused Worker and call tests passed 41/41, six Python service tests passed, and FFmpeg decoded live-generated samples. Public relay, runner uptime and physical Android playback need separate verification before calling the pilot ready.

## 2026-12-18 15:13 UTC / 21:13 Asia/Dhaka — Make Meenu and Nila easier to compare on a phone

- Replace the test voice dropdown with two touch-sized controls, a selected state and a named play button. Both read the same prerecorded sentence. Keep account gating, per-device choice, stop-on-switch behavior, and the distinction between preview and the live question. No change to the consent rules or audio provider.
- Focused call and Worker tests passed 38/38, including the named options, selected state and audio switching. Build and asset verification passed. End-to-end dynamic speech remains a separate pilot.

## 2026-12-18 15:05 UTC / 21:05 Asia/Dhaka — Recover missing voice preview controls

- The test learner confirmed the correct sign-in email but still did not see the voice picker after reopening. A separate API or cached app version can fail independently; the precise on-device cause was not verified.
- The signed-in test learner can render the two public, prerecorded samples without waiting for the eligibility endpoint. The app checks the existing test UUID fingerprint or the confirmed test email fingerprint; unrelated accounts still require the existing server decision. This is UI visibility only, not authorization for private data, providers, quotas or live call voice.
- Focused call and Worker checks passed 38/38, including a failed network eligibility check for the correct account and suppression for other/unverified accounts. Build and production asset verification passed. Physical playback still requires the learner's observation. No new APK or provider.

## 2026-12-18 14:56 UTC / 20:56 Asia/Dhaka — Meenu and Nila voice preview picker

- Adds the owner-approved Bangla female voice names মীনু (Meenu) and নীলা (Nila) to the test learner's pre-call screen. The picker is enabled by the signed-in account's fingerprint according to the Worker configuration; other students see no picker. The browser remembers the selection per signed-in user on that device.
- Both fixed MP3s say “আপনি আজ কী শিখেছেন?” Preview never opens the microphone or reserves a call, and switching/closing stops the current sample. This does not change the live call voice or connect to any paid or hosted speech model.
- Audio A/Meenu: [Tiny Swara](https://huggingface.co/Xeven7/tiny-swara) (Apache-2.0); [AI4Bharat Rasa](https://huggingface.co/datasets/ai4bharat/Rasa) (CC BY 4.0). Audio B/Nila: [SYSPIN Bengali Female](https://huggingface.co/SYSPIN/vits_Bengali_Female) (MIT weights), SPIRE Lab, IISc Bengaluru, SYSPIN corpus CC BY 4.0; [ONNX conversion](https://huggingface.co/codebucketsolutions/bolo-syspin-bengali-female). Generated and normalized locally; no reference person's identity is presented to the learner.
- Tested signed-in account gating, switching/remembering the selected sample and no mic or call reservation; tests and production bundle verification were run locally. Actual phone playback after rollout remains to be verified.

## 2026-12-18 14:27 UTC / 20:27 Asia/Dhaka — App-hosted Bengali audio playback test

- The owner reported hearing the in-call speaker test on a physical Samsung phone. Media output is functional; live question synthesis is still not verified.
- Add a distinct recovery control that plays a fixed 2.56-second Bengali sample (আপনি আজ কী শিখেছেন?) generated locally with eSpeak NG 1.52.0 and exported as MP3. It is a public Asikon asset with no private text, external API call, or paid service. It does not start capture, consume an answer turn, or replace the live question. Leaving the call cancels the sample.
- Updated the call UI, build/verification asset manifest, and tests. Focused call tests passed 8/8, build and asset verification passed, and FFmpeg decoded the MP3. Playback intelligibility on the physical phone and server-generated live questions are still pending.

## 2026-12-18 14:21 UTC / 20:21 Asia/Dhaka — Android question-audio recovery and speaker test

- The physical Samsung test opened the call and showed the question. Both automatic playback and pressing replay failed. No evidence yet establishes which Android engine or configuration caused the failure.
- On native playback failure, the installed test APK can now retry the exact question using a matching device-local browser voice when one is exposed. No extra speech vendor or permissions are introduced. A short in-app speaker test separates output from speech synthesis; it never starts the microphone or submits an answer.
- Changed `docs/student-app/src/pilot-call.js`, `docs/student-app/phase1.css`, and `tests/pilot_call.test.mjs`. Focused `node --test ../tests/pilot_call.test.mjs` passed 8/8, including native failure, wrong-language and remote-only voice rejection, speaker test, and mic gating. No new APK required for this update. Real Samsung playback and recognition are not yet verified.

## 2026-12-18 14:11 UTC / 20:11 Asia/Dhaka — Android-first voice check-in and full-screen polish

- Android now reports completion for each native spoken question with a matching turn token. The web UI starts native mic recognition only after that confirmation, ignores mismatches and late callbacks, and gives separate playback, microphone permission, audio, network and language messages. No changes to audio providers, consent, storage or daily limits.
- Restyled the active viewport with an edge-to-edge gradient, luminous orb and simpler controls. Keep the text answer hidden in voice mode; show explicit replay only if playback fails.
- Changed Android manifest/bridge/speech sources, `docs/student-app/src/pilot-call.js`, `docs/student-app/phase1.css` and `tests/pilot_call.test.mjs`. Focused `node --test ../tests/pilot_call.test.mjs` passed 6/6; Chromium 320×640 and 390×844 checked UI and simulated browser playback/recognition. Android sources compiled and a locally signed verification build passed apksigner; its signer differs from the existing download. A release upgrade needs the original signing key, plus playback and microphone testing on a physical phone. Existing APK unchanged.

## 2026-12-18 13:58 UTC / 19:58 Asia/Dhaka — Start check-in feedback and guarded retry

- The learner’s screenshot showed “Daily call already used” at the bottom of the start dialog. The daily production limit remains unchanged. Start now opens a full-screen connecting state immediately; a failed start returns to consent and displays the actionable reason directly below Start. A failed connection can be retried with the same reservation ID to avoid counting two calls.
- Added a bounded timeout, cancellation and validation of the server reservation timestamp. No microphone starts until a valid reservation and tutor playback finish. No data, quota, Android binary, or provider settings changed.
- Updated `docs/student-app/src/pilot-call.js`, `docs/student-app/phase1.css`, and `tests/pilot_call.test.mjs`. Focused Node tests cover timeout, duplicate clicks, quota response, invalid reservation and successful retry. User’s exhausted daily allotment cannot be retested as a new live call with this patch.

## 2026-12-18 13:53 UTC / 19:53 Asia/Dhaka — Reference-matched full-screen hands-free call

- Keep the consent entry, then fill the viewport on Start. The live call follows the supplied blue screen: question, orb, timer and mute, end and optional type controls. The answer field stays hidden in consented voice mode.
- Listen only after browser speech playback completes; forward one non-empty utterance, show a text fallback on mic failure, and cancel capture on mute, leaving the page or ending. Typed-only sessions still work. Files: `docs/student-app/src/pilot-call.js`, `docs/student-app/phase1.css`, `tests/pilot_call.test.mjs`. No backend, provider settings, Android binary or production data changed.
- `node --check`, `git diff --check`, focused guided-call tests and Chromium 320×640 / 390×844 simulated audio passed, including two automatic speak/listen turns, hidden input, retry and End. Android microphone/language voices still require a real-device pass. The legacy native playback bridge does not expose a completion event; automatic spoken turns rely on the browser speech engine.

## 2026-12-18 13:43 UTC / 19:43 Asia/Dhaka — Brand the first screen after tapping the phone

- The user’s mobile screenshot showed the pre-call consent screen, which the original visual release left unchanged. `docs/student-app/src/pilot-call.js` and `docs/student-app/phase1.css` now show the blue Asikon entry immediately, keep Start near the top, and move optional history and audio testing into expandable sections. Consent remains off by default with a visible provider disclosure and detailed text. The sample mic targets the sample text field, not the checkbox.
- `node --check`, `git diff --check`, the guided-call tests and a 390 px Chromium fixture verify visible Start with long prior history, optional history closed, consent, typed fallback, simulated transcript → AI text → read-back and End → review. Actual phone audio and the follow-up production release are not yet verified.

## 2026-12-18 13:37 UTC / 19:37 Asia/Dhaka — Asikon blue guided call screen

- Matched the exhibition reference inside the existing Study check-in: blue gradient and orb, real countdown, replay, Speak, End and Type answer. Preserved consent, the existing speech bridge, free tutor text, and reviewed sync; no new voice provider or migration.
- Changed `docs/student-app/src/pilot-call.js`, `docs/student-app/phase1.css`, and `tests/pilot_call.test.mjs`. Scoped transcript contrast to the active call so dark-mode rules cannot make the input unreadable.
- `node --test tests/pilot_call.test.mjs` passed 2/2. A 390 px Chromium fixture verified transcript, AI text passed to speech, legible answer field, no horizontal overflow, and End → review, using mocked speech and AI. GitHub Actions run 50305893398 passed before the contrast follow-up. No real Android microphone or production publish was verified.

## 2026-12-15 13:15:03 UTC / 2026-12-15 19:15:03 Asia/Dhaka — Production publish and live smoke check passed

- **Merge:** PR #65 was squash-merged after all PR checks passed. Main commit: `3080a5dd6cc234c8b35e0806516d53d1b353f84e`.
- **Cloudflare deployment:** [Run 49548487508](https://github.com/biswasitofficial-svg/Asikon/actions/runs/49548487508) completed successfully. The Student App is live at https://asikon.asikon.workers.dev.
- **Published release:** version `phase2-12`, build `629c863c871e`, commit `3080a5dd6cc234c8b35e0806516d53d1b353f84e`.
- **Live verification:** the post-deploy smoke test confirmed the exact commit in `/release.json`, HTML app mount, current `phase1.js` bundle, configured public Supabase URL/key, and no server-side secret fields in `/api/config`.
- **Main CI:** [Run 49548487630](https://github.com/biswasitofficial-svg/Asikon/actions/runs/49548487630) completed successfully after merge.
- **Database safety:** no production migration, learner data, Supabase secret or runtime variable was changed. The migration ledger was inspected read-only; `20261215103641_asikon_tutor_save_guard` remains applied and must not be replayed.
- **Remaining limitation:** this publish verifies the unauthenticated app shell and public config only. It does not prove real account login, course enrollment, live AI voice, Bangla microphone recognition or next-day homework on a physical phone. The production catalog currently has 124 planned courses and no published courses.

## 2026-12-15 13:12:44.110 UTC / 2026-12-15 19:12:44 Asia/Dhaka — Remote QA pipeline passed; production catalog read-only check

- **Successful CI:** [GitHub Actions run 49547812762](https://github.com/biswasitofficial-svg/Asikon/actions/runs/49547812762), commit `44a83b7a7b924c463e0a665b18429c283f1975f3`, completed successfully.
- **Full verification:** `npm test`, production build, output verification, source syntax checks, serverless API syntax checks, Vercel routing/cache regression, and production startup tests passed.
- **Production-smoke regression:** 8/8 tests passed (6 deployment-verifier cases plus the 2 existing production-startup tests).
- **Real Chromium browser:** Playwright 1.56.0 installed successfully on Ubuntu 24.04; the built Asikon app passed signed-out, sign-up and password-reset UI checks at 390px and 1440px, with no browser JavaScript errors, failed local assets or horizontal overflow.
- **Build verification:** Cloudflare app bundle and Vercel landing bundle output checks passed (32 and 45 required files respectively). Vercel preview status also passed.
- **Production Supabase read-only audit:** project `howlgoylhbuorzlojpaj` reports `ACTIVE_HEALTHY`; the production migration ledger includes `20261215103641_asikon_tutor_save_guard`. The expected catalog, enrollment, personal topic, question, attempt and task tables exist. The catalog currently has 124 public courses, all with status `planned`; there are zero published courses. `fundamentals-of-computer-engineering` is planned with zero course topics; `programming-fundamentals` is planned with three topics. No learner records were queried or changed.
- **Remaining release gate:** PR #65 is still unmerged. The new live Worker commit-identity and `/api/config` smoke check will run only after main-branch Cloudflare deployment. No production deployment or database write was performed by this CI run.

## 2026-12-15 13:10:42.056 UTC / 2026-12-15 19:10:42 Asia/Dhaka — Chromium smoke-test lifecycle fix

- **Observed CI run:** [49547500372](https://github.com/biswasitofficial-svg/Asikon/actions/runs/49547500372). Pinning to Ubuntu 24.04 fixed browser installation: Chromium 141 downloaded successfully. The real browser test then passed sign-in, sign-up, password-reset, mobile/desktop overflow and browser-error assertions.
- **Failure cause:** the test closed the browser after leaving the `sync_playwright()` context, so cleanup raised `Event loop is closed` after all UI assertions had passed.
- **Correction:** close Chromium inside the active Playwright context; the HTTP test server still shuts down in the outer `finally`.
- **Status:** fresh CI run required. No application code or production environment changed; no deployment occurred.

## 2026-12-15 13:09:02.490 UTC / 2026-12-15 19:09:02 Asia/Dhaka — Playwright runner compatibility fix

- **Observed CI run:** [49547252078](https://github.com/biswasitofficial-svg/Asikon/actions/runs/49547252078) — the 6 production-smoke unit tests passed and the 2 existing production-startup tests passed; the browser-install step failed before the Chromium UI test could start.
- **Cause from runner log:** GitHub's `ubuntu-latest` resolved to Ubuntu 26.04, which Playwright 1.56 does not support for Chromium dependency installation.
- **Correction:** pin the Asikon checks job to `ubuntu-24.04` and update `actions/setup-python` to v6. The application code and test assertions are unchanged.
- **Status:** a fresh PR CI run is required to verify the supported runner, Chromium installation and browser test. No production deployment or merge occurred.

## 2026-12-15 13:07:20.295 UTC / 2026-12-15 19:07:20 Asia/Dhaka — Remote QA and post-deployment verification automation prepared

- **Owner instruction:** The owner does not want to run PowerShell, Git, npm, or local test commands. From this point, use GitHub Actions, connected hosting/database services and cloud browser tooling wherever supported; do not ask the owner to operate a local development environment.
- **Branch:** `automation/production-browser-smoke`, based on main `0135bad30c8cb82996de7fef465bb2acc2ddd7c5`.
- **New production smoke verifier:** `docs/production-smoke.mjs` waits for the exact GitHub commit to be served by the Cloudflare Worker, then checks `release.json`, the HTML app mount, the built `phase1.js` asset, and the public `/api/config` response. It rejects an unconfigured Supabase endpoint or server-side secret fields in the public response and never prints the publishable key.
- **Regression coverage:** `tests/production_smoke.test.mjs` covers success, stale-release retry, missing Supabase configuration, accidental secret-field exposure, broken app shell, HTTPS and commit identity.
- **Real browser smoke test:** `tests/student_app_browser_smoke.py` uses Playwright Chromium against the built production bundle at mobile and desktop widths, and exercises signed-out, account creation and password-reset screens while checking browser errors and local asset failures.
- **CI wiring:** `docs/package.json` adds production-smoke unit tests to `test:production-startup`; `.github/workflows/phase1-checks.yml` installs Playwright Chromium and runs the real browser smoke test; `.github/workflows/cloudflare-deploy.yml` runs the live production smoke verifier only after Wrangler deployment completes.
- **Release safety:** Production still deploys only from `main`. The feature branch has not been merged or published. No production database migration, secret, account record or runtime variable was changed.
- **Verification status:** Awaiting GitHub Actions on the pull request. No local shell command or local test result is claimed. After the PR checks pass and the owner-authorized merge triggers Cloudflare deployment, the workflow must pass the live release-identity and endpoint checks before publication is marked successful.
- **Browser limitation:** Authenticated, real-student Course → MCQ → Voice → Homework testing requires a connected cloud browser profile and an approved disposable test account. TinyFish was identified as a suitable cloud browser service and connection was suggested; it is not yet connected, so no authenticated browser journey is claimed.


## 2026-12-15 12:50:26.457 UTC / 2026-12-15 18:50:26 Asia/Dhaka — Phase 0 Task 0.1 repository and request audit

- **Scope:** read-only baseline and GitHub request reconciliation. Read `AGENTS.md`, `docs/README.md`, `docs/STUDENT_APP.md`, `docs/DEPLOYMENT.md`, `docs/SELF_LEARNING_PLATFORM_MASTER_PROMPT.md`, `docs/IMPLEMENTATION_CHECKLIST.md`, and the last 200 lines of this log. Inspected the current main tree, student catalog/practice/voice paths, relevant migrations and regression tests.
- **Baseline:** remote `main` is `0135bad30c8cb82996de7fef465bb2acc2ddd7c5`. GitHub Actions main run [49248323111](https://github.com/biswasitofficial-svg/Asikon/actions/runs/49248323111) passed the full test/build/verify pipeline and production-startup smoke tests (2 passed, 0 failed). The separate Vercel status points to the Free-plan build-rate limit; it is not a failure of the Asikon Actions suite.
- **PR inventory:** 62 PRs total: 42 merged, 12 closed without merge and 8 open. All seven feature PR heads have green GitHub Actions/Cloudflare preview checks; the latest docs-only PR #64 head has successful app-and-research and Vercel preview checks. Mergeability, base branches, changed-file overlaps and remaining acceptance gates are documented in [`docs/REPOSITORY_STATUS.md`](docs/REPOSITORY_STATUS.md).
- **Owner guardrail correction:** reopened #33 and #52 after an earlier audit had closed them. They remain open/deferred; no PR is being closed, merged or deleted in this workflow.
- **Demo integration finding:** public catalog `course_topics` are separate from personal `asikon_topics`. Current `openPilotDialog()` uses `currentTopic()` from personal topics and the personal `practice_key`; the existing guided review creates a next-day task from the learner-approved `p_task`, not from a verified oral rubric. The required course→MCQ→viva→adaptive homework chain is therefore not yet complete.
- **Demo candidate:** use the existing Fundamentals of Computer Engineering pilot identity in a local/test fixture, synthetic student `student-a`, and test-only Binary Number Systems topic. The live pilot course remains planned/Coming Soon; no production enrollment or learner record was created.
- **Prior persistence failures:** PR #63 documents and fixes two reproduced edge cases: stale tutor completion after request expiry and Unicode-safe response/storage mismatch. Its 30 targeted tests and current PR checks passed. Authenticated live reply/persistence and the physical-phone voice failure remain unverified.
- **Files changed in this report PR:** `docs/REPOSITORY_STATUS.md` and this `DEVELOPMENT_LOG.md` only. No app source, tests, migration, secret, runtime configuration, production data or local working tree was changed. No local test command is claimed.
- **Remaining baseline limitation:** GitHub cannot expose the user's local Windows `git status` or uncommitted changes. Obtain that output before the next numbered implementation task. Physical-device voice logs are also unavailable; do not label fixture/transcript fallback as live voice.

## 2026-12-14 — Dedicated course details page and enrollment-to-Library flow

- Learning course cards now navigate to a dedicated `#course/<course-id>` route rather than rendering course details inside the catalog list.
- Added a dedicated route snapshot that loads the full catalog curriculum/resources and the signed-in learner's own enrollment row.
- Added a separate details-page layout with language switching, summary, level, duration, language, rating, price, course description, outcomes, prerequisites and curriculum/resource outline.
- Enrollment remains governed by existing availability and payment rules: published free courses can enroll; planned courses remain Coming Soon; paid checkout remains unavailable until connected.
- Successful enrollment navigates to Library and opens that course's detail/resources view. Existing RLS ownership rules remain in force.
- Add regression tests for distinct route navigation, enrollment persistence, resource visibility and planned-course behavior.

## 2026-12-14 — Fix missing Computer Engineering featured course and Upcoming spacing

- Live Supabase inspection showed there was no `fundamentals-of-computer-engineering` course row; the UI filter therefore had nothing to feature.
- Add an idempotent catalog seed migration for the bilingual free pilot course as a public planned/coming-soon record in the existing Academic Computer Science category. The migration does not overwrite an existing course or learner data.
- Expand the featured slug matcher to include the singular slug variant for compatibility.
- Add clear top spacing, divider and heading rhythm to the Upcoming Courses section, with mobile-specific spacing.
- Add a UI regression test asserting the pilot course appears above other upcoming courses.
- No production database migration or deployment is performed until the reviewed change is merged.

## 2026-12-14 08:35:49 UTC / 2026-12-14 14:35:49 Asia/Dhaka — Feature the Computer Fundamentals pilot above upcoming courses

- **User request:** Put the Google Drive-backed Fundamentals of Computer Engineering / Computer Fundamentals course first in the Learning catalog, and group the remaining courses below an Upcoming Courses heading.
- **Implementation:** Merged PR #60 (`feature/featured-computer-fundamentals`) to `main` as `c0c8de1df6d993ad7e08c0095d10060e15ed5d0f`. `docs/student-app/src/course-catalog.js` identifies the pilot by its canonical course slug and renders a Featured course section before Upcoming courses while preserving existing filters. Added a UI regression test in `tests/course_catalog_ui.test.mjs`.
- **Verification:** PR checks passed on head `44fb209cd2a35d0961f227519c3129f6a17d8d2a`: GitHub Actions app-and-research and Cloudflare Workers preview build. Main push CI [49245575777](https://github.com/biswasitofficial-svg/Asikon/actions/runs/49245575777) passed the full test/build/verify pipeline.
- **Production deployment:** Cloudflare deploy workflow [49245575815](https://github.com/biswasitofficial-svg/Asikon/actions/runs/49245575815) completed successfully. Worker `asikon` deployed to https://asikon.asikon.workers.dev; Wrangler reported Version ID `e88637f3-291e-446a-92fc-8c1319f09a23`.
- **Scope:** No course/catalog database records, resources, enrollments, or learner data were modified. No Supabase migration was applied. Existing branches and PR #51 were left untouched.
- **Limitation:** Deployment succeeded, but a signed-in visual/device check of the rendered Learning page was not performed in this session. The featured section will appear when the canonical pilot course row is present in the live catalog response.

## 2026-12-14 08:32:54 UTC / 2026-12-14 14:32:54 Asia/Dhaka — Feature the Computer Fundamentals pilot in Learning

- **Request:** Put the existing Google Drive-backed Fundamentals of Computer Engineering / Computer Fundamentals course first in Learning, and group all remaining catalog courses beneath an Upcoming Courses heading.
- **Branch:** `feature/featured-computer-fundamentals`, created from latest `main`. Existing branches and PRs were left untouched.
- **Implementation:** Updated `docs/student-app/src/course-catalog.js` to identify the pilot by its supported canonical slug (`fundamentals-of-computer-engineering` or `computer-fundamentals`), render it in a Featured course section before the Upcoming courses section, and retain current search/category/level/language filtering. No catalog records, resources, enrollment data or course status were modified.
- **Regression test:** Added a UI test asserting that the pilot course renders before the other course and that the remaining course appears under Upcoming courses.
- **Verification:** Source and test changes were committed to the feature branch. Automated test/build/preview results are pending the pull-request CI; no local test runner was available through the connected GitHub editing session.
- **Release boundary:** No merge, production migration, or production deployment was performed. PR #51 (catalog v2) was observed as open and unmerged at the time of this change; this branch is based on latest `main` and therefore does not assume PR #51 has merged.
- **Remaining limitation:** The Learning UI can feature the course once its corresponding course record is present in the live catalog data. The code change does not create or import the Google Drive course record itself.

## 2026-12-14 00:25:31 UTC / 2026-12-14 06:25:31 Asia/Dhaka — Deploy the free guided voice engine to Cloudflare production

- Merged [PR #57](https://github.com/biswasitofficial-svg/Asikon/pull/57) to `main` as commit `784d8536f8025f7bec09d0655922dd742aa97dfe`.
- GitHub Actions [Cloudflare deployment run 49184862246](https://github.com/biswasitofficial-svg/Asikon/actions/runs/49184862246) completed successfully. From `docs/`, it passed `npm ci`, `npm run build`, `npm run verify:build`, then `npx --yes wrangler@4.173.0 deploy --config wrangler.jsonc`.
- Wrangler deployed Worker `asikon` at `https://asikon.asikon.workers.dev`, production Version ID `f8de00b4-c831-4b36-bd3b-1ef211070410`.
- Deployment output confirmed bindings for `env.AI`, the Asikon Supabase URL and publishable key, `FREE_LLM_PROVIDER=gemini-groq`, and `ASIKON_FREE_AI_VERIFIED=true`. No Worker secret values were read or changed. Gemini/Groq secret presence remains unverified; verified Workers AI is configured as the final fallback.
- Main-branch [Asikon checks run 49184862260](https://github.com/biswasitofficial-svg/Asikon/actions/runs/49184862260) also passed the full test suite, production build/output verification, startup smoke tests, source syntax checks and Vercel routing/cache regression tests.
- **Deployment boundary:** only the Cloudflare student Worker was deployed. No Vercel landing-page deployment, Android APK build, Supabase migration or Cloudflare secret change was performed. The available session could not complete a live signed-in HTTP/physical-device voice test; Bangla speech, microphone permission, provider connectivity and 15-minute call behavior still require testing on a real Android phone.

## 2026-12-14 00:23:13 UTC / 2026-12-14 06:23:13 Asia/Dhaka — Add the consent-gated free guided voice engine

- **Starting point:** branch `feat/free-voice-engine` from `main` commit `a57879bdf87c3cdf3b23d7be8f8e1ae3c6ff90b0`; [PR #57](https://github.com/biswasitofficial-svg/Asikon/pull/57) was merged to `main` as commit `784d8536f8025f7bec09d0655922dd742aa97dfe`.
- Added authenticated Cloudflare Worker `POST /api/voice-turn`. It validates the student's session, explicit consent, language and turn identifiers; reuses the existing `asikon_reserve_call_turn` quota RPC; sends only the topic, prompt and transcribed answer to the configured text-model cascade; and returns one follow-up question. If no provider is configured or providers fail, it returns the prepared-question fallback without consuming quota when no provider is available.
- The endpoint uses Gemini first, Groq if Gemini is unavailable, and the already verified Cloudflare Workers AI binding as a final fallback. It reuses `generateTutorReply` identity redaction; provider errors are logged without learner text. No audio is sent by this endpoint and no voice transcript is persisted by this route.
- Reused the existing Android `SpeechRecognizer` and `TextToSpeech` bridge; changed the guided check-in client to call `/api/voice-turn` instead of embedding call-turn requests in `/api/ai-chat`.
- Added an unchecked-by-default consent disclosure in English and Bangla. It explains that the phone speech service may process microphone audio, Asikon does not record/store raw audio, Gemini free-tier content may be used by Google to improve products, Groq/verified Workers AI may be fallback providers, and typed-only guided practice remains available when consent is off. The server also rejects voice-turn requests without consent.
- Added regression coverage for authentication, consent, validation, identity redaction, Gemini-first/Groq-fallback, provider failure, quota denial and unavailable-provider behavior, plus a UI test proving typed practice remains available while native speech input is gated.
- **Affected paths:** `docs/student-app/worker.mjs`, `docs/student-app/src/main.js`, `docs/student-app/src/pilot-call.js`, `docs/package.json`, `docs/DEPLOYMENT.md`, `docs/IMPLEMENTATION_CHECKLIST.md`, `android/README.md`, `tests/voice_turn.test.mjs`, `tests/pilot_call.test.mjs`, and this log.
- **Verification:** GitHub Actions [Asikon checks run 49184664964](https://github.com/biswasitofficial-svg/Asikon/actions/runs/49184664964) passed `npm ci`, `npm test` (all suites, including 34 Cloudflare Worker tests and the new voice-turn tests), `npm run build`, `npm run verify:build` (32 required production files), `npm run test:production-startup`, browser/Worker/LLM syntax checks, serverless API syntax checks and `npm run test:vercel` (routing/cache regression only).
- **Production boundary at merge:** no Supabase migration, Cloudflare secret change, APK build or Vercel deployment was performed. The subsequent Cloudflare production deployment is recorded in the following entry. Gemini/Groq secret presence and real-provider connectivity are not verified; the physical Android microphone, Bangla speech, lock-screen and 15-minute call still require a real device.

## 2026-12-14 — Supabase secret-key support and tutor request recovery

- Created `fix/supabase-secret-key-header`; [PR #55](https://github.com/biswasitofficial-svg/Asikon/pull/55) was merged into `main` as commit `635cc903c3537ade16fdc7cafe59e011cdca347e`.
- Updated Worker admin requests to send opaque `sb_secret_` keys only in `apikey`; legacy `service_role` JWTs keep the existing `apikey` plus `Authorization: Bearer` headers. User-token requests are unchanged.
- If tutor reply finalization fails, the Worker retries the privileged finish RPC with `p_success=false`, then uses the authenticated student's own `asikon_fail_ai_request` RPC as fallback. The chat renders “The tutor could not save its reply — Retry” below the student's message; Retry reuses the request ID.
- Added migration `20261214010000_asikon_ai_request_recovery.sql`. Applied successfully to Supabase production project `howlgoylhbuorzlojpaj`; migration history records `asikon_ai_request_recovery` as version `20261214000004`. Allowance checks lazily fail only the authenticated student's pending requests older than 10 minutes; failed requests are excluded from daily quota and the short-window request limit.
- Verified the new RPCs and partial index exist, authenticated can execute the own-request failure RPC, anonymous cannot execute it, and Supabase reported no critical security issues.
- Added Worker header/finalization tests, PGlite tests for ownership, quota exclusion and stale cleanup, and a browser UI test for the inline error and retry flow.
- [Final PR checks](https://github.com/biswasitofficial-svg/Asikon/actions/runs/49180968100) and [main push checks](https://github.com/biswasitofficial-svg/Asikon/actions/runs/49182176510) passed the full docs test suite, production build, `verify:build`, startup smoke tests, source syntax checks and Vercel routing/cache tests.
- [Cloudflare deployment](https://github.com/biswasitofficial-svg/Asikon/actions/runs/49182176501) completed successfully. Wrangler deployed Worker `asikon` at `https://asikon.asikon.workers.dev`, version `6368bb4c-fc9d-46b9-82e9-96d38721d8fb`. The deployment output confirmed the Supabase project URL and publishable-key bindings. Existing Worker secret values were not read or rotated; the deployed code accepts both the new `sb_secret_` format and legacy JWT format.
- GitHub also reported a separate Vercel status failure due to its build-rate limit; no Vercel deployment was run by the Cloudflare workflow. The Cloudflare deployment itself succeeded.
- No Android APK build or deployment was performed.

## 2026-12-14 — Wrangler provider variables synchronized

- Created `chore/chat-ai-provider-vars` from merged C1 `main` commit `82df341`.
- Added the two non-secret production Worker variables visible in the Cloudflare Dashboard to `docs/wrangler.jsonc`: `FREE_LLM_PROVIDER=gemini-groq` and `ASIKON_FREE_AI_VERIFIED=true`. This keeps future Wrangler deployments in sync with the dashboard.
- Did not add API keys or `SUPABASE_SERVICE_ROLE_KEY` to source control; those remain Cloudflare secrets. No deployment or merge was performed by this change.

## 2026-12-14 — C1 final verification after reservation-secret guard

- [Asikon checks run 49153664549](https://github.com/biswasitofficial-svg/Asikon/actions/runs/49153664549) passed on commit [`5491164`](https://github.com/biswasitofficial-svg/Asikon/commit/5491164c999dfbf1c80bd1420d73c10faefeeb37), including the complete docs test suite, production build, `verify:build`, startup smoke tests, source syntax checks and Vercel routing/cache tests.
- Added a regression proving provider keys alone do not make AI configured when `SUPABASE_SERVICE_ROLE_KEY` is absent: without that secret, POST uses the guided-only reservation RPC and returns canned guided replies instead of invoking a model. The status contract now correctly reports guided-only in that configuration.
- No production GET, Worker logs, Cloudflare secret inventory, migration application, deployment or merge was performed.

## 2026-12-14 — C1 verification complete

- [PR #53](https://github.com/biswasitofficial-svg/Asikon/pull/53) is open and unmerged from `fix/chat-backend-status`, based on `main` `7d5a1bb`.
- [Asikon checks run 49153416088](https://github.com/biswasitofficial-svg/Asikon/actions/runs/49153416088) passed the full `npm --prefix docs test` suite, `npm --prefix docs run build`, `npm --prefix docs run verify:build`, production startup smoke tests, browser/serverless syntax checks and Vercel routing/cache tests.
- No migration, Worker secret, deployment or merge was performed. The production-account GET, Cloudflare log correlation and secret-presence inventory remain unverified for the access reasons recorded above.

## 2026-12-14 — C1 first CI feedback

- Initial PR run [49153283094](https://github.com/biswasitofficial-svg/Asikon/actions/runs/49153283094) found two UI-test fixture issues, not Worker implementation failures: the existing offline test still expected the removed generic message, and the new isolated status test omitted the Supabase MFA methods required by the app's startup gate.
- Updated the old assertion to expect the new explicit server-error state and completed the test auth fixture with the non-MFA assurance/factor responses. The rerun passed.

## 2026-12-14 — C1 chat backend status contract and UI states

- **Starting point:** branch `fix/chat-backend-status` created from latest `main` commit [`7d5a1bb`](https://github.com/biswasitofficial-svg/Asikon/commit/7d5a1bb39e5a9962bf02d6f35b4f864922c01981).
- **Confirmed source defect:** `GET /api/ai-chat` previously returned `configured: true` even when `useModel` was false. The UI treated every non-ready response as one generic unavailable state. The updated Worker computes model availability from the selected Gemini/Groq provider plus at least one provider key, or the explicitly verified Workers AI binding, and also requires the server-side reservation secret because the POST path falls back to canned guided replies without it.
- **Status contract:** successful GETs now return `{configured, mode: "ai" | "guided-only", reason}`; email verification, missing/expired sessions and server failures return the same fields with stable reason codes and appropriate HTTP statuses. The client distinguishes ready, guided-only, email verification, sign-in and server errors, and Retry forces another GET status check.
- **Production Supabase verification:** connected project `howlgoylhbuorzlojpaj` was `ACTIVE_HEALTHY`. PostgreSQL confirmed `asikon_begin_ai_request`, `asikon_chat_allowance`, `asikon_reserve_call_turn`, `asikon_finish_ai_request` and `asikon_guided_chat` exist in `public`. No migration was applied.
- **Migration history reconciliation required:** local filenames whose exact versions are absent from production history: `202612070001_phase1.sql`, `202612070002_asikon_access_refinements.sql`, `20261208030000_asikon_focus_and_personal_tasks.sql`, `20261210100000_asikon_course_enrollment_marketplace.sql`, `20261210132630_asikon_course_engagement_insert_policy.sql`, `20261213090000_asikon_free_tutor.sql`, `20261213100000_asikon_guided_chat.sql`, `20261213110000_asikon_guided_call_turns.sql`, `20261213120000_asikon_save_guided_review.sql`. Six of these have same-name production history entries under different versions: marketplace `20261210083044`, engagement insert policy `20261210133009`, free tutor `20261213141138`, guided chat `20261213141357`, guided call turns `20261213141537`, save guided review `20261213141638`. The phase1 and focus/personal-task files also need content comparison against their differently named production entries. Do not blindly apply these files.
- **Production diagnostic access limitation:** no test-account access token or originating browser session was available, direct outbound access to `asikon.asikon.workers.dev` was unavailable, and connected tools do not expose Cloudflare Worker logs or the production Worker secret inventory. A read-only Supabase PostgREST log query for the relevant chat RPCs returned no matching entries in the checked window; this is not a substitute for Cloudflare logs. The four requested runtime binding names (`FREE_LLM_PROVIDER`, `GEMINI_API_KEY`, `GROQ_API_KEY`, `ASIKON_FREE_AI_VERIFIED`) and the additionally required `SUPABASE_SERVICE_ROLE_KEY` therefore remain unverified; their values were not retrieved or recorded.
- **Verification plan:** `npm --prefix docs test`, `npm --prefix docs run build` and `npm --prefix docs run verify:build` are covered by the existing Asikon checks workflow. The new Cloudflare Worker tests exercise provider configuration and status errors; the UI tests exercise all five visible states and Retry.
- **Production safety:** no Cloudflare deployment, Supabase migration, secret change, or production database mutation was performed.

## 2026-12-13 17:33:40 UTC / 13/12/2026, 23:33:40 Asia/Dhaka — Deploy the separated student app to Cloudflare production

- Merged [PR #50](https://github.com/biswasitofficial-svg/Asikon/pull/50) as `6fc55b7714d8cd488c41dbc8e25b41888dc666da`.
- GitHub Actions [Cloudflare deployment run 49141063003](https://github.com/biswasitofficial-svg/Asikon/actions/runs/49141063003) completed successfully. It built and verified the student-app-only output, then deployed Worker `asikon` to `https://asikon.asikon.workers.dev`.
- Cloudflare reported production Version ID `752e5296-bac6-415e-81cb-c6f5f97da8ff` at deployment completion. The workflow no longer builds or deploys the landing page to a second Cloudflare Worker.
- GitHub Actions [main-branch checks 49141063007](https://github.com/biswasitofficial-svg/Asikon/actions/runs/49141063007) also passed: `npm ci`, `npm test`, default build and verification, production-startup smoke tests, browser/Worker/API syntax checks, and the Vercel landing/routing regression build.
- The independent landing source remains in `docs/landing-page/`; its Vercel build path is preserved and tested. This deployment record does not claim a separate Vercel production publish or a physical browser/mobile test.
- Remaining release checks: real-account sign-in and password recovery, live Supabase read/write and account isolation, AI tutor provider availability, mobile rendering, and the physical 15-minute voice session.

## 2026-12-13 17:31:58 UTC / 13/12/2026, 23:31:58 Asia/Dhaka — Verify the Vercel compatibility shims and separated app build

- GitHub Actions [run 49140883615](https://github.com/biswasitofficial-svg/Asikon/actions/runs/49140883615) passed on the updated folder-separation PR head.
- The run passed `npm ci`, the complete `npm test` suite, `npm run build`, `npm run verify:build`, production-startup smoke tests, browser/Worker/API syntax checks, and `npm run test:vercel`.
- The Vercel routing test confirms all four project-root `api/` entrypoints delegate to the implementation in `student-app/api/`; the Vercel landing build and its `/student.html` app route also pass.
- No local test result is claimed. Real-account sign-in, live Supabase writes, physical mobile rendering, AI provider connectivity and the voice session remain outside automated CI and still need production smoke testing.

## 2026-12-13 17:30:11 UTC / 13/12/2026, 23:30:11 Asia/Dhaka — Preserve Vercel API compatibility after source separation

- Kept Vercel's required project-root `api/` entrypoints as thin CommonJS shims that delegate to the real handlers in `student-app/api/`. This preserves the optional Vercel-hosted student route and its authenticated API behavior while the production app remains on Cloudflare.
- Added a regression assertion for all four root API shims and extended CI syntax checks to cover both the Vercel shims and isolated handler implementations.
- Updated the project and deployment guides to distinguish the root Vercel route shims from the source implementations.
- Verification for this correction is pending the next PR CI run; no local test result is claimed.

## 2026-12-13 17:28:40 UTC / 13/12/2026, 23:28:40 Asia/Dhaka — Pass the separated app and landing-page regression suite

- GitHub Actions [run 49140549410](https://github.com/biswasitofficial-svg/Asikon/actions/runs/49140549410) completed successfully on the folder-separation PR branch.
- From `docs/`, the runner passed `npm ci`, `npm test`, `npm run build`, `npm run verify:build`, and `npm run test:production-startup`.
- Browser, research, service-worker and Worker syntax checks passed: `node --check student-app/src/main.js`, `node --check student-app/research.mjs`, `node --check student-app/sw.js`, `node --check student-app/worker.mjs`, and `node --check student-app/src/server/llm.mjs`.
- Serverless adapter syntax checks passed for `student-app/api/voice-session.js`, `config.js`, `student.js`, `ai-chat.js` and `student-app/lib/cloud.cjs`.
- `npm run test:vercel` also passed, confirming the optional Vercel landing build still packages the app at `/student.html` while the default build stays student-app-only.
- No local execution is claimed. This validates repository tests/builds, not real-account authentication, live Supabase writes, mobile rendering, AI provider connectivity or physical voice-call behavior.

## 2026-12-13 17:22:22 UTC / 13/12/2026, 23:22:22 Asia/Dhaka — Separate the student app from the Vercel landing page

- **User request:** keep the production student application and the public landing page in separate source folders; keep the student app on its Cloudflare URL and do not spend this change on landing-page redesign or content.
- **Source layout:** moved the active app shell, browser modules, Cloudflare Worker, app assets, API adapters and shared server helpers into `docs/student-app/`. Moved the landing HTML and its static assets into `docs/landing-page/`. Retained shared npm/build/test tooling and deployment configuration in `docs/`; retained the older local-preview student files in the app folder.
- **Build boundary:** changed `docs/build.mjs` and `docs/verify-build.mjs` so the default Cloudflare build packages only the student app (plus the APK file needed by its stable download route). The optional `--landing` build is still available for the existing Vercel project and packages the landing source with the student app at `/student.html`.
- **Production routing:** updated `docs/wrangler.jsonc` to use `student-app/worker.mjs`. Changed the Cloudflare deploy workflow to publish only the student app Worker; it no longer deploys the separate landing Worker. The Vercel landing source remains isolated and its existing `docs/vercel.json` build path is preserved.
- **Compatibility:** updated the regression-test imports and source paths, Cloudflare config assertions, project documentation and repository architecture notes. No database schema, Supabase records, auth logic, student UI behavior or research pipeline was intentionally changed.
- **Affected paths:** `docs/student-app/**`, `docs/landing-page/**`, `docs/build.mjs`, `docs/verify-build.mjs`, `docs/wrangler.jsonc`, `.github/workflows/cloudflare-deploy.yml`, `.github/workflows/phase1-checks.yml`, `tests/**`, `README.md`, `AGENTS.md`, `docs/README.md`, `docs/DEPLOYMENT.md`, `docs/STUDENT_APP.md`.
- **Verification commands scheduled in GitHub Actions:** from `docs/`, `npm ci`, `npm test`, `npm run build`, `npm run verify:build`, `npm run test:production-startup`, browser/Worker/API `node --check` commands, and `npm run test:vercel`. At the time of this entry, these checks have **not yet run on the refactor branch**; no local test result is claimed.
- **Remaining limitations:** production auth, Supabase data writes, AI tutor connectivity, physical mobile rendering and the 15-minute voice call still require real-account/device verification. This refactor is on a separate branch and is not yet merged or deployed to production.

## 2026-12-13 16:49 UTC / 2026-12-13 22:49 Asia/Dhaka — Make Gemini/Groq provider failures degrade to guided practice

- Updated [`docs/worker.mjs`](docs/worker.mjs) so a failed Gemini → Groq → Workers AI cascade in the regular free tutor chat leaves the reply empty and uses the existing guided-practice fallback. It records provider name and error message only through `console.warn`; it does not log learner prompt content.
- The free `call-turn` follow-up path now returns `{question:null}` on provider failure, matching the existing Workers AI behavior instead of returning an error response.
- Added two regression tests in [`tests/cloudflare_worker.test.mjs`](tests/cloudflare_worker.test.mjs): all three providers failing still gives the chat HTTP 200 guided-practice reply and provider-only warning; all three failing on a follow-up gives HTTP 200 with `{question:null}`.
- Verification: GitHub Actions [run 49136855227](https://github.com/biswasitofficial-svg/Asikon/actions/runs/49136855227) passed. The runner installed locked dependencies and executed the full `npm test` suite, `npm run build`, and `npm run verify:build` from `docs`; all steps succeeded.
- Scope: only `docs/worker.mjs`, `tests/cloudflare_worker.test.mjs`, and this log entry changed. PR #49 remains unmerged.

## 2026-12-13 16:47 UTC / 2026-12-13 22:47 Asia/Dhaka — Use Groq's current completion-token parameter

- Updated the Groq Chat Completions request in [`docs/src/server/llm.mjs`](docs/src/server/llm.mjs) from deprecated `max_tokens` to `max_completion_tokens`, matching the current [Groq API reference](https://console.groq.com/docs/api-reference). Added a test assertion for the exact request field in [`tests/llm.test.mjs`](tests/llm.test.mjs).
- Verification: GitHub Actions [run 49136226648](https://github.com/biswasitofficial-svg/Asikon/actions/runs/49136226648) passed `npm ci`, `npm test`, `npm run build`, `npm run verify:build`, production-startup, syntax and Vercel routing checks.
- This is a provider-request compatibility correction only; no deployment, UI, Android, database, or paid Realtime changes.

## 2026-12-13 16:44 UTC / 2026-12-13 22:44 Asia/Dhaka — Correct the free tutor provider path for Cloudflare Worker production

- **Architecture correction:** production AI requests run through [`docs/worker.mjs`](docs/worker.mjs); legacy `docs/api/*` and `docs/lib/*` Vercel adapters are not the production runtime. No `docs/api/voice-turn.js` was created.
- **Provider module:** added [`docs/src/server/llm.mjs`](docs/src/server/llm.mjs), an ES module that accepts the Worker `env` object and does not read `process.env`. Provider order is Gemini REST → Groq Chat Completions → the existing `@cf/meta/llama-3.1-8b-instruct` Workers AI binding. Each failed provider falls through to the next; a typed HTTP 503 is returned only after all available providers fail. The Workers AI fallback remains subject to the existing `ASIKON_FREE_AI_VERIFIED === "true"` billing-safety gate.
- **Rollout safety:** the existing free tutor path selects the new cascade only when `FREE_LLM_PROVIDER=gemini-groq`. When unset or `workers-ai`, the previous Workers AI path and guided-practice fallback remain unchanged. Both the regular tutor reply and free `call-turn` use the selected mode. The paid OpenAI Realtime voice-session handler is untouched.
- **Prompt privacy:** before any provider call in the new mode, the module constructs a learning-only payload (language, topic, recent role/content messages and open task title/reason). It removes identity keys, the authenticated user's ID/email/name, name values found in user/app metadata, email addresses, UUIDs and labelled IDs. No profile/session/request/call identifiers are added to the prompt. Added direct sanitizer tests and an end-to-end Worker test that inspects the actual Gemini request body.
- **Compatibility and configuration:** [`docs/lib/llm.cjs`](docs/lib/llm.cjs) is now only a dynamic-import compatibility wrapper. [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) documents `GEMINI_API_KEY` and `GROQ_API_KEY` as Worker Secrets, `FREE_LLM_PROVIDER` as a runtime variable, CLI secret setup, and the required Gemini free-tier consent disclosure (Google may use free-tier submitted content to improve Google products). `docs/wrangler.jsonc` was not changed and contains neither provider secret.
- **Tests and CI:** [`tests/llm.test.mjs`](tests/llm.test.mjs) covers provider order, HTTP/timeout failures, Workers AI fallback, 503 only after all providers fail, sanitization and env overrides. [`tests/cloudflare_worker.test.mjs`](tests/cloudflare_worker.test.mjs) covers Worker wiring, identity redaction and the unchanged default path. Updated [`docs/package.json`](docs/package.json) so `npm test` includes the LLM tests and [CI](.github/workflows/phase1-checks.yml) runs the aggregate suite and Worker/module syntax checks.
- **Full verification:** GitHub Actions [run 49135871661](https://github.com/biswasitofficial-svg/Asikon/actions/runs/49135871661) completed successfully. It ran `npm ci`, `npm test`, `npm run build`, `npm run verify:build`, production-startup tests, Worker/module syntax checks and Vercel routing tests. Every step passed. The aggregate `npm test` includes database, LLM, UI, navigation, research and Cloudflare Worker suites.
- **Environment note:** a local `git clone` was attempted but this execution environment could not resolve `github.com`; the full install/test/build sequence was therefore executed by the repository's GitHub Actions runner instead. No local test success is claimed.
- **Commit trail:** [Worker provider wiring](https://github.com/biswasitofficial-svg/Asikon/commit/d028d5a7fc887db85533e6cd0ef5b7faa9f4a11d), [identity-redaction hardening](https://github.com/biswasitofficial-svg/Asikon/commit/0145d7c72baa13c6596ad43c132c69fc8b9b4e0b), and [aggregate CI suite](https://github.com/biswasitofficial-svg/Asikon/commit/81592efed2adb5a708fb05f785a3426013dfab4f).
- **Release status:** committed and pushed to `feature/free-voice-engine`; validation-only [draft PR #49](https://github.com/biswasitofficial-svg/Asikon/pull/49) remains open and unmerged. No production deployment was performed and no Cloudflare secret values were configured. To activate Gemini/Groq later, configure the two Worker Secrets and set the flag only after the student consent text is live. No UI, Android, database, or paid Realtime changes.

## 2026-12-13 16:21 UTC / 2026-12-13 22:21 Asia/Dhaka — Add the isolated Gemini-first free LLM provider adapter

- **Scope:** one small backend-only slice on `feature/free-voice-engine`. Added [`docs/lib/llm.cjs`](docs/lib/llm.cjs) with Gemini REST `generateContent` first and Groq's OpenAI-compatible Chat Completions as fallback. No UI, Android, endpoint, database, deployment or paid Realtime behavior changed.
- **Provider defaults:** `gemini-3.8-flash` is the default because Google's current [Gemini API pricing page](https://ai.google.dev/gemini-api/docs/pricing) lists it under the Free tier. `openai/gpt-oss-20b` is the Groq default because it appears in the [Groq Free Plan limits](https://console.groq.com/docs/rate-limits) and supports JSON Object Mode. Both defaults can be overridden with `GEMINI_MODEL` and `GROQ_MODEL`.
- **Fallback behavior:** a missing Gemini key, Gemini HTTP 429/5xx, timeout/network failure, or malformed/empty Gemini response triggers Groq. Each provider request has a 12-second timeout. Non-retryable Gemini 4xx errors do not silently switch providers. If Groq is missing or also fails, the helper throws a typed 503 error; it never invents a tutor response.
- **Tests:** added [`tests/llm.test.mjs`](tests/llm.test.mjs) with mocked `fetch` for Gemini success, 429 fallback, missing-key fallback, timeout fallback, both providers failing, non-retryable 4xx, and model overrides. Added `npm run test:llm` and wired it into `test:app` in [`docs/package.json`](docs/package.json).
- **Verification:** in an isolated scratch workspace containing the exact committed source and test files, ran `npm run test:llm` (7 passed, 0 failed) and `node --check lib/llm.cjs` (passed). A full repository clone was unavailable because this execution environment could not resolve `github.com`; no project-wide suite is claimed. All provider calls were mocked; no real API request or key was used.
- **Status: locally tested, not physically verified.** No endpoint calls this helper yet. Provider credentials, consent/age eligibility, live model responses, deployment and physical Android behavior remain unverified. Google's Free-tier Gemini content may be used to improve Google products; the required student consent disclosure must be completed before enabling that provider. Free-tier availability and organization-level quotas can change.

Code and tests: [provider adapter commit](https://github.com/biswasitofficial-svg/Asikon/commit/797086a68bc5300686b405c57926d982a4f18685).

## 2026-12-13 14:17 UTC / 2026-12-13 20:17 Asia/Dhaka — Free chat and the daily tutor call

- Built the [student call](docs/src/pilot-call.js) around device speech, a server-timed 15-minute session, a 14-minute wrap-up, scored practice, learner-approved notes and next-day tasks. Web and Android use the same account and topic attempts. The [Worker](docs/worker.mjs) supplies the verified-free Workers AI path and a server-authored guided mode; the Vercel endpoint uses the same handler.
- Applied the four Asikon free-tutor migrations to the existing Supabase project. They enforce independent UTC allowances, reserve call turns, and persist approved reviews and tasks transactionally. The [Android development APK](docs/about-static/Asikon.apk) is version 0.3.0, signed with the same certificate as the prior download; Android v2 and v3 signature checks passed.
- Passed `npm --prefix docs run test:database` (9), `test:ui` (28), `test:navigation` (navigation script and 9 landing checks), `test:cloudflare` (15), `test:vercel` (10), `build` and `verify:build`. Tests exercise time boundaries, duplicate requests, the 21st message, provider-quota fallback, ownership and duplicate task prevention.
- Local release candidate; database migrations applied. Free-tier billing entitlement and live model replies are unverified, so model inference defaults off. Lock-screen delivery, actual bilingual audio and a physical next-day follow-up await device testing.

## 2026-12-13 11:22 UTC / 2026-12-13 17:22 Asia/Dhaka — Center research flow cards

- Centered the two research-track headings, badges and step descriptions in the [landing page](docs/about.html). Local Chromium checked child and parent horizontal centers at 390 and 1280 px in both languages and themes.
- Ran `npm --prefix docs run test:vercel` and `node --test tests/landing_background.test.mjs tests/landing_header.test.mjs`: 19 checks passed. Awaiting publication.

## 2026-12-13 11:03 UTC / 2026-12-13 17:03 Asia/Dhaka — Restore light-theme section visibility and reorder the landing footer

- Fixed white-on-white headings, descriptions, icons and controls in the problem and early-user download sections of the [bilingual landing page](docs/about.html). Both footers now center the theme-specific logo, Asikon wordmark, links and research disclaimer above the install bar.
- Ran `npm --prefix docs run test:vercel` and `node --test tests/landing_background.test.mjs tests/landing_header.test.mjs` (19 passed). Local Chromium check `python /tmp/asikon-footer.py` covered English/Bengali at 390 and 1280 px in both themes. Sampled text contrast was at least 5.34:1 in light and 5.91:1 in dark. Physical-device and production verification pending.

## 2026-12-13 10:17 UTC / 2026-12-13 16:17 Asia/Dhaka — Explain the daily proactive call

- Updated the bilingual introduction and three prototype cards in [the landing page](docs/about.html) to explain who the app helps, the planned tutor-led call, next-day practice and follow-up. Larger crops show details of existing prototype screens.
- Ran `npm --prefix docs run test:vercel` (10 passed), `node --test tests/landing_background.test.mjs tests/landing_header.test.mjs` (9 passed) and `python /tmp/test-asikon-copy.py` (Chromium, English/Bengali and dark/light at 360, 820 and 1440 px). Checked image decoding, crop, planned-feature label and page overflow. Local verification only.

## 2026-12-13 07:11 UTC / 2026-12-13 13:11 Asia/Dhaka — Dark landing-page text contrast

- Extended the [dark-theme preview](https://github.com/biswasitofficial-svg/Asikon/pull/45) in [about.html](docs/about.html). Chromium showed brand-blue text on dark surfaces for journey steps, demo values and research labels. Applied light ink to those labels and download links, retaining solid brand-blue action surfaces.
- Ran `npm --prefix docs run test:vercel` (10 passed) and `node --test tests/landing_background.test.mjs tests/landing_header.test.mjs` (9 passed). Chromium checked both languages at 360 and 1024 pixels and verified the reported dark-blue label pattern was absent at 390 pixels. Local release candidate.

## 2026-12-13 — Restore the original interactive landing page and apply the approved matte palette

- Rebased the landing-page HTML on the exact historical `docs/about.html` version (`57a49b4`) rather than the later responsive redesign. This preserves the original five-step journey, clickable BKT demo, animated reveal/motion and research carousel.
- Applied the newer charcoal/white palette tokens, with restrained matte card depth, clearer section dividers and a more readable mobile title/one-line author row.
- Added box-and-arrow diagrams for the independent CoMTA and OULAD experiments; updated the existing deliverables cards to show completed offline work, the prototype check and pending teacher review without implying live student prediction.
- Added the current student-prototype screenshots and consent information in the original page's card/section language. Restored the footer logo and verified links.
- Kept `/` as the only canonical landing URL, redirected `/about` and `/about.html`, routed `/student` to the current app, and retained the no-store stable APK route. The stable APK URL serves the latest committed binary; publishing a new Android binary still requires a rebuild signed with the preserved release keystore.

## 2026-12-13 04:54 UTC / 2026-12-13 10:54 Asia/Dhaka — Restore research identity on the banner landing page

- Restored the full conference abstract title and author order on the centered [bilingual landing page](docs/about.html). Added top navigation for methods, progress, next studies and sources. Study progress refers to the [thesis draft](thesis/Thesis_Draft.md), [evaluation status](evaluation/Run_Status.md) and [teacher review protocol](research_protocol/teacher_review_protocol.md).
- Checked both languages at 320, 390, 820 and 1440 pixels, tab destinations, page overflow and centered byline. Production build verification, navigation checks and nine Vercel routing checks passed locally.

## 2026-12-13 04:39 UTC / 2026-12-13 10:39 Asia/Dhaka — Integrate and release research landing page

- Merged the approved [redesign](https://github.com/biswasitofficial-svg/Asikon/commit/a5a7257) with the newer [main revision](https://github.com/biswasitofficial-svg/Asikon/commit/57a49b4). Preserved current service-worker, host and sign-in handling and latest smart header behavior. Reused the Bangladesh study photo in the hero. Updated the existing layout and runtime checks for the static page.
- Passed `npm --prefix docs run build`, `verify:build`, `test:vercel`, `test:navigation`, `test:ui` and `test:cloudflare`. Live checks follow the production push.

## 2026-12-12 22:40 UTC / 2026-12-13 04:40 Asia/Dhaka — Thesis-aligned bilingual landing page

- Replaced the [interactive prediction demo](docs/about.html) and unfinished media with accessible static content and real check-in, learning and task screens. The check-in and home illustrations use synthetic UI fixtures. The blue brand, application links, Android and legacy sign-in routing are retained. The [stylesheet](docs/about-static/landing.css) uses responsive grids, solid graphite surfaces and a light theme.
- Linked the [thesis](thesis/Thesis_Draft.md), [run status](evaluation/Run_Status.md) and [planned teacher review protocol](research_protocol/teacher_review_protocol.md). Distinguished the two independent studies, measured activities and pending evaluations. No personal prediction, projected grade or performance percentage is presented.
- Passed `npm --prefix docs run build -- --landing`, `npm --prefix docs run verify:build -- --landing`, the standard build and output verification, Cloudflare and UI suites. Local Chromium checked both languages and both themes at 390, 820 and 1440 px, FAQ, header scroll behavior, image loading and horizontal overflow. App, APK and three source links returned HTTP 200. Before/after images were captured; physical-device review, publication and post-deployment verification are pending.

## 2026-12-12 13:23 UTC / 2026-12-12 19:23 Asia/Dhaka — Hide the landing header on upward scroll

- Updated the [landing page](docs/about.html) scroll handler to hide the header on upward movement and show it on downward movement or at the top. A six-pixel movement threshold filters jitter. Keyboard focus reveals header controls and reduced-motion preferences disable the slide.
- Ran `npm --prefix docs run build -- --landing` and verified the header bounds through both scroll directions and top restoration in Chromium at 360 and 1024 pixels. Theme and language controls remained usable. Publication pending.

## 2026-12-12 13:07 UTC / 2026-12-12 19:07 Asia/Dhaka — Route production landing traffic to the correct entry

- After publishing [e0778b2](https://github.com/biswasitofficial-svg/Asikon/commit/e0778b2), the live Vercel root matched the student HTML despite the root rewrite. Cloudflare already served the correct app and temporary About redirect. Updated the [Vercel build command](docs/vercel.json) to select the landing output and preserve the student entry for legacy clients.
- Verified `npm --prefix docs run build -- --landing` produces an index identical to about.html and a student.html with the app root. Standard `npm --prefix docs run build` and `npm --prefix docs run verify:build` passed for Cloudflare.

## 2026-12-12 13:05 UTC / 2026-12-12 19:05 Asia/Dhaka — Temporary landing and student app domain split

- Prepared a [Vercel root rewrite](docs/vercel.json) to the bilingual landing page. Both language versions link to the Cloudflare app. The [Worker](docs/worker.mjs) serves the app at root and redirects About requests temporarily to Vercel. No expiration date was specified.
- Rebuilt the [Android wrapper](android/src/com/asikon/student/MainActivity.java) against the Cloudflare origin. The landing page routes legacy Android WebViews and Vercel sign-in callbacks back to their existing same-origin app entry.
- Verified the signed APK via `bash android/build.sh`, ran `npm --prefix docs run build`, `npm --prefix docs run verify:build` and `npm --prefix docs run test:cloudflare` (8 passed). Checked Worker root and About routing and the Vercel rewrite locally. Chromium checked both languages and themes at 360 and 1024 px. Production and physical Android verification pending.

## 2026-12-12 13:02 UTC / 2026-12-12 19:02 Asia/Dhaka — Names-only research team

- Simplified both [About page](docs/about.html) team sections to the existing heading and three names in their original order. Removed the affiliation, portraits, initials, roles and biography.
- Ran `npm --prefix docs run build` and `npm --prefix docs run verify:build`. Both passed. Checked the built HTML for three list entries and the absence of portraits and description paragraphs in each language. Publication pending.

## 2026-12-12 12:54 UTC / 2026-12-12 18:54 Asia/Dhaka — About production release

- Published [e68bc0f](https://github.com/biswasitofficial-svg/Asikon/commit/e68bc0f) to main. Production checks surfaced a misplaced rewrite inside the [Vercel response headers](docs/vercel.json). Restricted the rewrite to the top-level route list and verified all header entries contain only source and headers. Both the clean-checkout production build and asset verification passed. The [Cloudflare Actions job](https://github.com/biswasitofficial-svg/Asikon/actions/runs/48976538454) reached deployment but lacked the Wrangler API token. Live-domain verification follows the corrected push.

## 2026-12-12 12:38 UTC / 2026-12-12 18:38 Asia/Dhaka — Public About page and Asikon branding

- Connected Settings → About Asikon and More → Support to the public [landing page](docs/about.html). The uploaded bilingual layout, illustrations, fonts and interactive controls are bundled locally by the [web build](docs/build.mjs). Vercel rewrites /about to the public HTML asset. Cloudflare serves the same asset with its static HTML routing.
- The supplied GitHub APK URL returned 404. The download button and QR now target the bundled development-signed Android build. The QR uses the primary Vercel domain. Used the blue logo asset supplied in the landing page archive for the [web icon](docs/icon.svg), student interface, installable web app and [Android launcher](android/AndroidManifest.xml).
- Passed `npm --prefix docs run build`, `npm --prefix docs run verify:build`, `npm --prefix docs run test:navigation` and `npm --prefix docs run test:ui` (27 tests). Local Chromium loaded /about directly, switched to Bangla and light mode, and confirmed no horizontal overflow at 360 and 1024 px. `bash android/build.sh` produced a verified v2/v3-signed pilot APK. Live deployment and physical-device installation remain pending.

## 2026-12-12 06:36 UTC / 2026-12-12 12:36 Asia/Dhaka — Restore the original navigation icons

- Restored the Home, Learning, Chat and More artwork from commit 37ddf56 in the [student interface](docs/src/main.js). Added locally bundled Lucide geometry for missing actions, including teacher support and daily check-in, and corrected the Settings gear. [Icon license](docs/assets/lucide-LICENSE.txt)
- Adjusted [navigation styles](docs/phase1.css) for equal glyph dimensions, legible selected chat dots, and the Home mask in the chat drawer.
- Ran `npm --prefix docs run build`, `npm --prefix docs run verify:build`, `npm --prefix docs run test:navigation` and `npm --prefix docs run test:ui`. All passed (27 UI tests). A local Chromium fixture using the production styles and navigation renderer measured 25 × 25 px for all four selected glyphs at 320, 390 and 768 px, with visible Home/Learning masks and distinct chat dot fill. Physical Android and production deployment are pending.

## 2026-12-12 06:28 UTC / 2026-12-12 12:28 Asia/Dhaka — Shared navigation and action icons

- Replaced the incomplete shape map, navigation masks and chat controls with [locally bundled SVGs](docs/src/app-icons.js) from [Phosphor Core 2.1.1](https://www.npmjs.com/package/@phosphor-icons/core/v/2.1.1). Settings uses a gear and study planning and daily check-in use distinct calendar glyphs.
- Production build, output verification, navigation suite and UI suite passed. Chromium measured unchanged 25px glyph boxes when switching Home to Learning at 320, 390 and 768px with selected color rgb(242,245,243). Physical Android WebView and publication pending.

## 2026-12-11 17:42 UTC / 2026-12-11 23:42 Asia/Dhaka — Guided voice pilot

- Added [device speech and typed check-ins](docs/src/pilot-call.js), editable daily notes, owner-scoped offline pending saves and timed invitations. Profile settings include English/Bangla and conversation style. Android includes a local test notification when permissions allow.
- [Worker](docs/worker.mjs) and [Vercel](docs/api/voice-session.js) require an explicit server setting before paid voice can start. Default is off even when credentials exist.
- Ran the production build and artifact verification, navigation, UI and Cloudflare tests. Built and verified a development-signed Android APK. Physical-device audio, notification delivery, cross-browser usability and production cloud sync require a release and pilot measurements.

## 2026-12-11 15:49 UTC / 2026-12-11 21:49 Asia/Dhaka — Shared charcoal canvas

- Matched the initial [page](docs/index.html), [manifest](docs/manifest.webmanifest), [browser theme](docs/src/main.js), and [route surfaces](docs/phase1.css). Removed green hero fills and the black backing behind navigation.
- Local production build and output verification passed. Mobile visual review and publication pending.

## 2026-12-11 15:43:11 UTC / 2026-12-11 21:43:11 Asia/Dhaka — Unified dark palette

- Harmonized [app colors](docs/phase1.css) around a near-black canvas, neutral green-tinted surfaces, readable light text and evergreen actions. Matched home, More icons, navigation, tabs, chat and search; retained the borderless composer.
- Verified with `npm --prefix docs run build`, `npm --prefix docs run verify:build`, and `git diff --check`. Physical device and visual verification remain pending; not yet published.

## 2026-12-11 15:34:35 UTC / 2026-12-11 21:34:35 Asia/Dhaka — Dark interface refinement

- Updated [shared interface styles](docs/phase1.css) with neutral charcoal surfaces, clearer text, restrained borders, active navigation and tabs, and a rounded chat area inspired by the supplied references. Existing routes and actions remain intact.
- Verified with `cd docs && npm run build && npm run verify:build` and `git diff --check`. Visual review on a physical mobile device and deployment remain pending.

## 2026-12-11 10:37 UTC / 2026-12-11 16:37 Asia/Dhaka — Refined chat composer and search inputs

- Preserved the latest two-row chat composer layout, removed its outer border and input focus outline, and kept the charcoal surface with subtle elevation. Improved focus feedback on composer actions without adding a ring to the text field. Search inputs now use the same borderless charcoal treatment. Updated [chat input styles](docs/phase1.css).
- `cd docs && npm run build` and `npm run verify:build` passed; verifier found 31 required production files. `git diff --check` passed. Physical Android keyboard validation remains pending.

## 2026-12-10 19:52:34 UTC / 2026-12-11 01:52:34 Asia/Dhaka — Quiet chat and search inputs

- Refined chat composer, global search and settings search to use neutral rounded input surfaces and readable text. Removed the green input focus ring, retaining keyboard focus feedback for buttons and forced-colors mode.
- Passed `npm run build`, `npm run verify:build`, `npm run test:ui`, and `git diff --check`. Android keyboard appearance still needs physical-device verification.

## 2026-12-10 19:47:47 UTC / 2026-12-11 01:47:47 Asia/Dhaka — Chat keyboard layout

- Hide the main navigation only when the chat composer is focused and the mobile viewport shrinks for the keyboard. Place the composer above the visual viewport inset and restore navigation after keyboard dismissal.
- Removed the rectangular container focus outline and retained a rounded focus indicator around the input.
- `npm run test:ui` passed 26 tests. `npm run build`, `npm run verify:build`, and `git diff --check` passed. Actual Android keyboard and phone-screen validation remain pending.

## 2026-12-10 18:00:35 UTC / 2026-12-11 00:00:35 Asia/Dhaka — Web voice endpoint and open-tab invitation

- Added a Cloudflare Worker voice-session endpoint matching the existing authenticated voice flow, with quota reservation, owner checks and provider connection. Added an Answer/Later invitation while the signed-in web tab is open at the scheduled time.
- Passed `npm run test:cloudflare`, `npm run test:ui`, `npm run build` and `npm run verify:build`. Actual provider credentials and live voice have not been verified. Browser-closed delivery requires Web Push and a server scheduler and is not implemented by this change.

## 2026-12-10 17:04:20 UTC / 2026-12-10 23:04:20 Asia/Dhaka — Shared More-style tab bars

- Reused More's horizontal tab treatment throughout in-page tablists. [Shared styles](docs/phase1.css) provide scrollable pills, a green selection and visible keyboard focus. [Tab navigation](docs/src/main.js) supports arrow keys, Home and End and restores focus after rerender.
- Passed `npm run build`, `npm run verify:build`, `npm run test:ui` and `git diff --check`. Production and physical phone verification are pending.

## 2026-12-10 16:59:45 UTC / 2026-12-10 22:59:45 Asia/Dhaka — Shared Home palette across Asikon

- Applied Home's black canvas, charcoal surfaces and evergreen actions to navigation, course and library cards, chat, Profile, Settings, and account screens through [shared theme tokens](docs/phase1.css). Matched the standalone [research workspace](docs/research.css) to the same palette.
- Passed `npm run build`, `npm run verify:build`, `npm run test:ui` (26 tests), and `git diff --check`. Local changes are ready for release. Production and device inspection are pending.

## 2026-12-10 16:35:27 UTC / 2026-12-10 22:35:27 Asia/Dhaka — Knowledge growth and early support signals

- Replaced the Profile rings with two indicators. [Knowledge growth](docs/src/profile-learning-signals.mjs) pairs the latest answers to the same question across two seven-day windows. The second ring shows a transparent weekly support score from planned and missed study days, difficulty and confidence. A stale check-in leaves the ring unscored.
- Applied a private [profile check-in column](supabase/migrations/20261210164434_asikon_profile_support_checkin.sql). The support score is a heuristic. Deployment of a personal OULAD risk model requires compatible inputs and validation on local outcomes.
- Verified using `node --test tests/profile_learning_signals.test.mjs`, `npm run build`, `npm run verify:build`, `npm run test:ui` and `git diff --check`. This change is local pending publication. Physical device verification is pending.

## 2026-12-10 16:27:01 UTC / 2026-12-10 22:27:01 Asia/Dhaka — Full-width Profile cover and private social links

- Added an edge-to-edge mobile cover with overlay shortcuts, circular avatar, rounded tabs, and responsive learning cards. Settings supports cover upload and removal and editing five optional contact links.
- Applied an additive profile migration for the cover path and links. Inspected live Storage policies and confirmed read, upload, update and removal are scoped to the authenticated user's first path segment. [Migration](supabase/migrations/20261210162736_asikon_profile_cover_and_links.sql)
- Used [Simple Icons](https://simpleicons.org/) for the four social platform glyphs. Passed `npm run test:ui` (26 tests), `node --test tests/profile_links.test.mjs`, `npm run build`, `npm run verify:build` and `git diff --check`. Physical-device verification, live release are pending.

## 2026-12-10 16:18:43 UTC / 2026-12-10 22:18:43 Asia/Dhaka — Profile reference layout

- Redesigned the [Profile](docs/src/main.js) with a centered existing avatar, a dark abstract cover, rounded navigation tabs, and rings for task completion, practice accuracy, and active days. [Responsive styles](docs/phase1.css) retain the app palette.
- Ran `npm run build`, `npm run verify:build`, `npm run test:ui`, and `git diff --check`. [Profile assertions](tests/phase1-ui.test.mjs) cover the three rings and existing navigation. Local implementation, with production and physical-phone verification pending.

## 2026-12-10 05:17 UTC / 2026-12-10 11:17 Asia/Dhaka — 123 planned courses and Coming Soon catalog

- **Course source:** imported the complete 123-title initial Computer Science & Technology list from Section 9 of `docs/SELF_LEARNING_PLATFORM_MASTER_PROMPT.md`; no adjacent course ideas or invented titles were added.
- **Supabase Free project:** applied `20261210051135_asikon_course_catalog_planned_status` (adds `planned` status, stable `sort_order`, and public planned-course visibility) and `20261210051236_asikon_course_catalog_seed_planned_courses`. Current totals: 12 categories, 123 public planned courses, 246 Bengali/English title+summary localization rows, zero published courses.
- **Content integrity:** all 123 entries are explicitly marked `planned` / Coming Soon. No curriculum modules, lessons, learning resources, enrollment, prices or assessment content were fabricated. Price is not displayed for planned courses. Publication remains an admin action after curriculum/resource review.
- **RLS:** simulated an authenticated non-admin student and confirmed 123 planned course rows and 246 localizations are readable. Anonymous SELECT remains denied. Existing personal course/topic data remains unchanged.
- **UI:** Learning → Courses now includes both public planned and published courses; planned cards show Coming Soon, hide price, and state that enrollment is not open. Category counts include planned courses. Stable per-category ordering uses `sort_order`; level/language filters retain courses marked `all` / `both`.
- **Regression tests:** latest main commit `6b3e8a68ea51ca51a8a97a71b3e325d1fcd33d5e`; GitHub Actions run 230 completed successfully, including database policy/transaction tests, student UI interactions, clean build, Worker runtime and syntax checks.
- **Deployment:** PR #31 (`release/planned-course-catalog-2026-12-10`) was squash-merged into `main` as commit `7cf1042da1a3cb9cb4f994ee608083afd18116df`. Cloudflare Workers Build check run `148921812338` completed successfully; production Worker version `e84d7479-0824-4628-b3f7-6d84f03720f9` is deployed. GitHub Actions run 236 also completed successfully.
- **Vercel:** Free daily deployment limit remains exhausted. Do not upgrade; Cloudflare is the only production target.
- **Remaining:** perform a real Android/mobile smoke test and author/review real course curricula, lessons, resources and assessments before publishing any course. The deployed Learning → Courses catalog lists all 123 Coming Soon entries; the existing personal course remains under My Courses.

## 2026-12-10 05:03 UTC / 2026-12-10 11:03 Asia/Dhaka — Existing Free Supabase catalog activation and release preparation

- **User constraints:** keep all Asikon work on free tiers; no paid upgrades, new Supabase projects, or new Supabase branches. Keep the existing GitHub repository, Supabase project and Cloudflare Worker.
- **Supabase:** applied the additive course catalog foundation as migration `20261210045853_asikon_course_catalog_foundation` and the bilingual category seed as `20261210045856_asikon_course_catalog_seed_categories` to the existing project `howlgoylhbuorzlojpaj`. The database now contains 12 categories and 24 English/Bengali localization rows. No placeholder catalog courses are created; published catalog course count is currently zero.
- **Compatibility:** existing `asikon_courses`, `asikon_topics`, profile and learner data remain intact; current counts are one personal course, one personal topic and one profile. No table was dropped, renamed, truncated or repurposed.
- **Security:** all 20 new catalog tables have RLS enabled; anonymous SELECT is not granted; authenticated access is policy-controlled. The single verified owner account was bootstrapped as the initial platform admin. Migration `20261210050304_asikon_course_helper_functions_private` moved SECURITY DEFINER authorization helpers into non-exposed `asikon_private`; public RPC wrappers now run as SECURITY INVOKER. Post-migration Supabase security checks report no findings for these four course helper RPCs.
- **Migration consistency:** GitHub migration filenames were aligned to the exact versions recorded by Supabase. The database regression test was updated to load the versioned migration files and the private-helper hardening migration.
- **GitHub:** PR #30 was marked ready and squash-merged into `main` as commit `5cdb2ab1c91866777ebb5573fdee0fd7cff2b23f`. GitHub Actions run 221 (feature head) and run 222 (production merge commit) both completed successfully.
- **Cloudflare:** the connected GitHub integration reported the branch Preview deployed at `https://53ebd621-asikon.asikon.workers.dev`. After the merge, Cloudflare Workers Build check run `148914581639` completed successfully on the production commit; Build ID `f23203fa-ff1d-4b69-a889-529ccfabbb7f`, Worker version `21aa190c-911e-46b5-9c04-b902fe9a8da7`. Production Worker `https://asikon.asikon.workers.dev` is deployed from `main`.
- **Vercel:** the Vercel bot reported the free daily deployment cap was reached. Do not upgrade; Vercel is not the production target. Keep Cloudflare as the primary deployment path.
- **Remaining:** run a real Android/mobile browser smoke test and populate the catalog with real courses. The deployed catalog shows the 12 categories; actual catalog course cards require course content to be authored and published by an authorized admin/instructor. The existing personal course remains under **My Courses**.

## 2026-12-10 04:38 UTC / 2026-12-10 10:38 Asia/Dhaka — Phase 2 Learning Course Catalog UI

- **User-visible issue:** the supplied screenshot showed the legacy personal-course list on the production hostname `asikon.asikon.workers.dev`. The earlier Phase 1 work was a database foundation only; it had not replaced the Courses UI.
- **Implementation:** the Learning → Courses view now opens a bilingual catalog. It includes 12 CS & Technology category cards, category search, course search and level/language filters, course detail, localized outcomes/prerequisites, ordered modules/topics/lessons and published resource links.
- **Compatibility:** the existing personal `asikon_courses` / `asikon_topics` system remains intact under a separate **My Courses** view, including its Add a course and Add a topic forms and existing practice/discussion navigation.
- **Database integration:** the Learning snapshot reads the new catalog tables using bounded ranges. Missing catalog schema is detected and handled with an explicit migration-pending notice; the existing Learning route continues to load. Added a separate idempotent migration to seed only 12 bilingual category rows. No sample courses, prices, instructors, resources or learner records are seeded.
- **Tests:** new `tests/course_catalog_ui.test.mjs` covers catalog/category/course navigation, English/Bengali curriculum and resources, and the missing-migration fallback. `tests/course_catalog.test.mjs` verifies the 12-category bilingual seed and idempotency.
- **CI:** GitHub Actions [run 214](https://github.com/biswasitofficial-svg/Asikon/actions/runs/48473350605) passed. Database suite 7/7; UI suite 21/21; Worker runtime 7/7; startup 2/2; clean bundle build, output verification, navigation, research and syntax checks passed.
- **Cloudflare:** latest app-source commit [7596143](https://github.com/biswasitofficial-svg/Asikon/commit/75961438f1f61a478a0357dd9b6c41ba82ea5564) was reported as Deployed at [https://6496bc5a-asikon.asikon.workers.dev](https://6496bc5a-asikon.asikon.workers.dev). This is a version-specific branch Preview URL, not the production hostname. Documentation-only commits after this app commit do not change the deployed bundle. Manual mobile-browser smoke test remains pending.
- **Release boundary:** PR #30 remains unmerged. No Cloudflare/Vercel production deploy was performed. The Phase 1 catalog schema and category seed migrations remain unapplied to shared Supabase; the Preview therefore uses the safe fallback taxonomy and will show no published catalog courses until the schema is applied and real courses are created/published by authorized staff. Manual Android browser smoke test remains pending.

## 2026-12-10 03:15:23 UTC / 2026-12-10 09:15:23 Asia/Dhaka — Course catalog migration hardening and final CI

- **Hardening:** the audit trigger now records taxonomy, course localizations, skills/prerequisites, modules/topics/lessons, resources and resource tags; the actor role is captured from the platform-role table. The RLS test now verifies that unsafe javascript: resource URLs are rejected by the database constraint, not merely blocked by RLS.
- **Final verification:** GitHub Actions [run 201](https://github.com/biswasitofficial-svg/Asikon/actions/runs/48462835934) completed successfully for the latest migration/test changes. Build and output verification passed; startup 2/2; Worker runtime 7/7; database 6/6 including course catalog tests 2/2; student UI 19/19; navigation, research, legacy-demo and syntax steps all passed.
- **Preview:** the Vercel PR preview status is success. Cloudflare Worker runtime tests are green, but a hosted Cloudflare Preview deployment has not been run/verified. No production deployment was triggered.
- **Database:** the additive migration remains unapplied to the shared Supabase project. No Supabase development branch was created; the tool requires explicit cost confirmation for a branch. Existing production schema and learner data remain unchanged.
- **Next gate:** obtain explicit approval for the Supabase schema migration or an approved development branch, then proceed to Phase 2 Learning catalog UI. This PR remains draft and unmerged.

## 2026-12-10 03:10:32 UTC / 2026-12-10 09:10:32 Asia/Dhaka — Course catalog Phase 1 CI verification

- **PR:** Draft [#30](https://github.com/biswasitofficial-svg/Asikon/pull/30), head commit 4c14411302abb0aad0431d1fb91d73207ba3d84b. The PR remains unmerged.
- **CI:** GitHub Actions runs [48462091704](https://github.com/biswasitofficial-svg/Asikon/actions/runs/48462091704) (run 197) and [48462381504](https://github.com/biswasitofficial-svg/Asikon/actions/runs/48462381504) (run 198) both completed successfully; run 198 validates the final documentation/checklist commit. The clean production bundle build and output verification passed; startup smoke tests passed 2/2; Cloudflare Worker runtime configuration regression tests passed 7/7; database suite passed 6/6, including both new course-catalog tests; student UI interaction tests passed 19/19. Navigation, model parity, legacy demo, research workspace and browser/serverless syntax steps also completed successfully.
- **Exact test commands:** from docs/, npm run test:database (6/6), npm run test:ui (19/19), npm run test:cloudflare (7/7), npm run build, npm run verify:build, npm run test:production-startup (2/2), npm run test:navigation, npm run test:models, npm run test:legacy-demo and npm run test:research-workspace. The GitHub workflow executed these checks successfully.
- **Preview/deployment distinction:** the Vercel PR check reported success for its preview build; this is not the production site. Cloudflare Worker runtime tests passed, but a hosted Cloudflare Preview deployment has not been physically verified. No Vercel production or Cloudflare production deployment was triggered.
- **Database:** migration is still only in the feature branch. A Supabase development branch was not created because branch creation requires explicit cost confirmation; the shared Supabase project has not been migrated. No production schema or learner data was changed.
- **Remaining:** review the additive migration on an approved Supabase development branch, verify Cloudflare Preview deployment, then continue Phase 2 Learning catalog UI. Phase 3+ features remain deferred as documented.

## 2026-12-10 03:08:17 UTC / 2026-12-10 09:08:17 Asia/Dhaka — Course catalog Phase 0 audit and Phase 1 foundation prepared

- **Request:** implement the Asikon Self-Learning Platform Master Prompt inside Learning, following its explicit phased sequence and preserving the existing student application.
- **Audit:** confirmed the app uses the vanilla-JavaScript bundle in docs/src/main.js and docs/src/cloud.js; existing personal asikon_courses/asikon_topics and private asikon_resources are separate from the new public catalog. Verified instructors already exist in asikon_teachers.
- **Schema:** added an additive migration for platform roles, bilingual category/subcategory taxonomy, public platform courses, course localizations, skills/prerequisites, course staff, modules/topics/lessons and localizations, curated resources and localizations, tags, and a privileged audit log. Existing tables and student records are not renamed, dropped, truncated or repurposed. Verified teachers are copied into the new role table only when verified; no fake course/resource/instructor/student content is seeded.
- **Security:** RLS is enabled on every new table. Students have no instructor/admin grant; instructors can create private drafts and edit only assigned draft/in-review courses; reviewers are read-only; publication, taxonomy and role assignment are admin-controlled. Public users see only published catalog/resource rows. Admin-role assignment remains service-role-only.
- **Files:** migration [b0742be](https://github.com/biswasitofficial-svg/Asikon/commit/b0742be6613393bc7456812b34546a755354b600), RLS/compatibility test [2bee48a](https://github.com/biswasitofficial-svg/Asikon/commit/2bee48ae7d6a9f716434aaf153cb81f86c44cff3), database test script [878b54c](https://github.com/biswasitofficial-svg/Asikon/commit/878b54c679738bc0ff6ceb9e2c1b51643ec2b2b0), and Phase 0/1 architecture/RLS note [25c5a55](https://github.com/biswasitofficial-svg/Asikon/commit/25c5a55c33fb8413823ae8b5be20ff507c77ee9f).
- **Verification:** new test is wired into docs/package.json. New-branch GitHub CI is successful (runs 197 and 198). Planned exact commands: from docs/, npm run test:database, npm run build, npm run verify:build, and npm run test:cloudflare; the full CI suite must also pass. 
- **Deployment/database:** changes are on a feature branch only. The new migration has not been applied to the shared Supabase production project. No Cloudflare Preview deployment, Vercel deployment, production setting or live app was changed. Cloudflare Preview remains a separate verification gate; no real learner records are used in a public static deployment.
- **Deferred:** Course Catalog UI (Phase 2), student Add Course/custom courses (Phase 3), roadmap/progress (Phase 4), mentorship (Phase 5), assessment/projects (Phase 6), certificates (Phase 7), enrollment/pricing workflows (Phase 8), catalog population (Phase 9) and final QA/deployment (Phase 10) are not claimed as complete.

## 2026-12-09 08:54:30 UTC / 2026-12-09 14:54:30 Asia/Dhaka — Chat-style navigation, More drawer, Search/Settings and blue Dot call

- **Request:** preserve the existing Home content and Asikon learning pages while matching the supplied mobile navigation, menu, search, settings and Dot voice-call references.
- **Navigation and Dot:** the standard bottom bar now has three icon-only destinations — Home, Dot and More — with white glyphs and an ash-grey rounded selected background. Opening Dot uses the full-screen chat layout and places the existing AI message composer in the bottom navigation slot. AI Tutor, Guided Practice, Daily Check-in, voice controls and conversation history are retained.
- **More, Search and Settings:** More opens a full-screen drawer with Home/Dot/More, Learning Space, learning-mode shortcuts, recent chats, New, Search and Settings. Search shows recent queries and actual uploaded/saved learning resources; live search covers courses, topics, tasks, notes and conversations. Search and Settings inputs remain unfocused on entry so Android's keyboard appears only after a tap. Settings exposes existing account, study routine, reminder, voice, privacy/data and sign-out actions; its bottom search filters the available settings.
- **Voice and data:** Dot's voice-call surface now uses the blue gradient, white Speaker control, red End control and dark-blue Mute control. PWA theme color and the Android wrapper's status/navigation bars switch to blue during a voice session and restore afterward. Added Search/Settings route snapshots only; no database schema, Supabase credentials or learner records were changed.
- **Verification:** GitHub Actions run [48264091675](https://github.com/biswasitofficial-svg/Asikon/actions/runs/48264091675) completed successfully. Production bundle build, bundle verification and startup smoke tests passed (2/2); Cloudflare Worker runtime configuration tests passed (7/7); PostgreSQL policy/transaction/account-isolation tests passed (4/4); Student UI interaction tests passed (19/19); navigation/Search/Settings/voice static checks passed; model parity, legacy demo, research workspace and source-syntax checks passed. A follow-up run will validate the final system-bar/theme additions.
- **Deployment:** Cloudflare Workers & Pages is configured with production branch `main`, project root `docs/`, build `npm ci && npm run build` and deploy `npx --yes wrangler@4.17.1 deploy` ([deployment instructions](docs/DEPLOYMENT.md)). The PR is tested before merge; live Worker response and physical-device keyboard/audio behavior remain to be verified after publication.

# Asikon development log

This is the ongoing engineering handover record. Times use UTC and Asia/Dhaka (UTC+06:00). Entries distinguish implementation, test evidence, deployment and unresolved work. Code/test references are engineering citations, not academic literature citations. No secrets or learner records belong here.

## 2026-12-08 22:38:45 UTC / 2026-12-09 04:38:45 Asia/Dhaka — Continue More from the three-icon navigation release

- Reviewed concurrent main-branch changes through [1e828d4](https://github.com/biswasitofficial-svg/Asikon/commit/1e828d4). Built on the dedicated More page, private resource library, three-icon navigation and full-screen voice UI. The earlier local design using Profile as More was discarded.
- [More](docs/src/main.js) now has six horizontally scrollable sections. Daily routine and Data & help group existing actions. Removed introductory promotional panels. Added keyboard selection with automatic tab visibility. [Styles](docs/phase1.css) use black surfaces, dark green action backgrounds and white active text (8.46:1 contrast on #10583c).
- From docs/ ran `npm run test:ui`, `npm run test:navigation`, `npm run build`, `npm run verify:build` (27 runtime files) and `npm run test:production-startup` (two cases). All passed. Updated [UI regression coverage](tests/phase1-ui.test.mjs) for the existing three-icon navbar and its actual chat entry. Physical device testing is pending.
- Added a prioritized [feature list](research_protocol/PRODUCT_FEATURE_GAPS.md) and pilot dependencies. Release phase2-6 prepared for publication.

## 2026-12-08 15:11:59 UTC / 2026-12-08 21:11:59 Asia/Dhaka — Ash chat surfaces and compact route titles

- Updated [the student shell](docs/src/main.js) to show the brand on Home, a single destination title on other student screens, and a Profile shortcut in guided chat/check-in. [Shared styles](docs/phase1.css) distinguish chat participants with two ash shades and keep navigation glyphs white on a rounded ash selection.
- Updated asset identifiers for phase2-5. From docs/, ran `npm run test:ui`, `npm run test:navigation`, `npm run build`, `npm run verify:build` and `npm run test:production-startup`. All passed after correcting a stale manifest test expectation and restoring Profile access in check-in. [Navigation checks](tests/student_navigation.test.mjs) · [UI interaction checks](tests/phase1-ui.test.mjs)
- Compared the supplied conference abstract with the active student app, stored experiments and teacher protocol. [Feature gap analysis](research_protocol/PRODUCT_FEATURE_GAPS.md) prioritizes next-day retries and resource-backed recommendations. This entry records local verification. Physical-phone testing and validation of individual risk scores remain pending.

## 2026-12-08 15:03:47 UTC / 2026-12-08 21:03:47 Asia/Dhaka — Minimal UI published and live theme verified

- GitHub commit [`b2cc1c5`](https://github.com/biswasitofficial-svg/Asikon/commit/b2cc1c53fd0b3b3c2a6060d9a261dbd4884224a4) contains the navigation, Profile and pure-black theme changes. Vercel production deployment `dpl_4YMG6m5zJsxLB3ftz6bKfsp67ZMx` reported READY. The primary domain returned phase2-4 and that exact commit from `/release.json`.
- Live browser verification reached the compact signed-out form. Computed body background was `rgb(0, 0, 0)`, background-image was `none`, and page animation was `none`. The primary live tab was marked for user review. No credentials were entered.
- Authenticated Profile and cross-page layout were inspected using a clearly labeled local test fixture; delayed requests, cached navigation and account isolation are covered by the automated interaction/cache tests. No real learner account was accessed, and physical-phone rendering remains unmeasured. [5][11][12]
- This documentation-only follow-up records publication and visual evidence after observing the result; it does not alter application code or research claims.

## 2026-12-08 15:01:29 UTC / 2026-12-08 21:01:29 Asia/Dhaka — Minimal black UI and navigation repair prepared

- **Request:** remove the separate loading/flash screen on every navigation, make the application background pure black, simplify copy and update Profile. The previous route branch explicitly replaced the complete screen with “Opening your learning space…” before fetching the destination, and page-entry opacity animation replayed on each render. [2]
- **Navigation:** keep the existing page visible while a destination loads. Its main content is temporarily inert so actions cannot accidentally run against a different route. Successful loads swap the content directly; failures retain the previous screen and offer a retry message. Previously loaded routes reuse account-scoped in-memory data for up to 60 seconds, with pending-request deduplication. Mutations and account changes invalidate cached data; late responses cannot replace the current route or refill a cleared cache. Hash navigation no longer renders the same page twice. The initial app startup/recovery flow remains available. [2][11][12]
- **Theme/copy:** use a #000 page canvas in the application, startup shell, refresh page and manifest theme. Remove page-entry animation, colored background gradients, decorative image blocks and large glow effects. Keep quiet dark surfaces and the existing four-destination bottom navigation. Shorten authentication, Learning and Dashboard copy and collapse the add-topic form by default. [1][3]
- **Profile:** replace the large cover and duplicate metric/achievement panels with a compact initials/name/email identity, three summary counters, and Overview/Activity/About/Settings tabs. Overview shows the study routine and recent activity; editing, privacy choices, export, legacy backup access and sign-out remain available in Settings. Remove the unsupported empty phone-number row. [2]
- **Verification:** `npm run test:ui` passed all seven test files, including delayed-route/no-loading-screen behavior, rapid cancellation, cached Profile navigation, failure retry, cache expiry and account/mutation invalidation. `npm run test:navigation`, `npm run build`, `npm run test:production-startup`, `npm run verify:build` (19 runtime files) and `git diff --check` passed. Browser QA used a clearly labeled local test fixture: Profile and Learning rendered, computed html/body background was rgb(0,0,0), body background-image was none, page animation was none, and the desktop viewport had no horizontal overflow. No real learner records were used. [5][6][10][12]
- **Release:** prepared as phase2-4 with updated script/style/cache identifiers so the new Profile and theme do not reuse prior assets. GitHub/Vercel publication is authorized by the user’s existing codeword response. This entry records preparation and observed checks; live deployment is verified separately. Physical-phone rendering has not been measured. No database, provider credentials or research results changed.

## 2026-12-08 14:45:24 UTC / 2026-12-08 20:45:24 Asia/Dhaka — Live browser and latest code verified

- Cloud Browser became available during this continuation. Opened `https://asikon.vercel.app/` and observed the loading screen advance to “Welcome back”, with Email, Password, Sign in, Create an account and Forgot password controls. The final page was not blank; the live tab was marked for user review. No credentials were entered and no private learner records were accessed.
- The primary-domain release endpoint now reports `phase2-3`, commit [`7c16abc`](https://github.com/biswasitofficial-svg/Asikon/commit/7c16abcc0accc464668b9d9fa8aa963433ee98b1). Two newer commits had arrived since this log was last updated. They were preserved; this continuation modifies documentation only.
- Rechecked the latest `7c16abc` source in an isolated worktree. `npm run build`, `npm run test:ui` (all six test files passed), `npm run test:production-startup` (the production startup test file passed), and `npm run verify:build` (19 required runtime files) completed successfully. [5][6][10]
- This live desktop-browser observation supersedes the earlier Cloud Browser limitation for the current session. The initial failure cause on the reporting physical phone remains unconfirmed, and that phone has not been inspected.

### Intervening changes — reconstructed from Git metadata

- **2026-12-08 13:17:55 UTC / 19:17:55 Asia/Dhaka:** [`7c16abc` — Fix profile cache updates and speed up Asikon](https://github.com/biswasitofficial-svg/Asikon/commit/7c16abcc0accc464668b9d9fa8aa963433ee98b1). Updates profile/cache handling, startup and worker resources, asset/release versions, and the related cloud/UI/startup verification files. The complete diff is the source of truth; this entry documents an existing commit rather than claiming those changes were implemented in this continuation.
- **2026-12-08 12:49:01 UTC / 18:49:01 Asia/Dhaka:** [`40c2367` — Add social-style student profile dashboard](https://github.com/biswasitofficial-svg/Asikon/commit/40c23673c7721e70fdcda0b101bb0eff1210fcb3). Adds the profile dashboard implementation, corresponding styles and UI regression assertions in `docs/src/main.js`, `docs/phase1.css` and `tests/phase1-ui.test.mjs`. Timestamp is the Git commit time, not an inferred work-session duration.

## 2026-12-08 12:33:18 UTC / 2026-12-08 18:33:18 Asia/Dhaka — Startup repair published and production artifact verified

- Published repair commit [`ac3f3e6`](https://github.com/biswasitofficial-svg/Asikon/commit/ac3f3e65f819d48beea990a0ccc32f6455d626c0) to GitHub `main`. Vercel production deployment `dpl_3c3YHaEYx1mceXN2KF7MfAT6ijsv` reported READY and the primary domain returned `{"version":"phase2-2","commit":"ac3f3e65f819d48beea990a0ccc32f6455d626c0"}` from [release metadata](https://asikon.vercel.app/release.json).
- The live HTML, JavaScript and [refresh page](https://asikon.vercel.app/recover.html) were fetched successfully. Live JavaScript SHA-256 `cc806ab46c8e61ce5196af3fd98fc6186b92bf9cf5b1398f42945d1f01d46690` exactly matched the locally tested production artifact.
- A DOM smoke test of the downloaded live bundle reached “Welcome back” with email/password controls and no uncaught JavaScript errors. Together with the 15 UI/recovery tests and two production-artifact smoke tests, this confirms the tested startup/recovery behavior; it does not replace a test on the reporting phone. [5][10]
- The exact initial phone-specific failure remains unconfirmed because Cloud Browser initialization was unavailable. The user can open the primary URL normally or use the refresh page to remove only Asikon shell caches/registration while retaining account storage.
- This follow-up updates documentation only; it records observed publication evidence rather than assuming deployment from a successful GitHub push.

## 2026-12-08 12:30:37 UTC / 2026-12-08 18:30:37 Asia/Dhaka — Startup recovery repair prepared and locally tested

- **Incident opened:** 2026-12-08 12:25:23 UTC / 18:25:23 Asia/Dhaka, when the first diagnostic time was recorded. The user reports a blank screen immediately on opening the primary Vercel link, before sign-in. The exact cause on that physical phone has not been reproduced.
- **Observed baseline:** primary-domain release metadata identifies `phase2-1`, commit [`d5d7f39`](https://github.com/biswasitofficial-svg/Asikon/commit/d5d7f39ec05307fe48bcd7562c47d9076967a79d). Live HTML and the module returned HTTP 200. A DOM smoke test of the downloaded, unmodified production bundle reached the signed-out form without JavaScript errors. This establishes server/bundle availability, not physical-browser correctness.
- **Startup changes:** added a visible startup shell with inline critical contrast/styles and an always-available refresh link. External CSS loads without blocking that shell. An independent inline watchdog reveals recovery if external startup scripts never finish. The application now emits `asikon:ready` after inserting a completed screen, rather than before rendering; loading placeholders do not announce readiness. [1][2]
- **Network/cache changes:** service-worker requests have an eight-second deadline. Navigation falls back to the cached shell, or explicit HTML with a recovery link if no cached shell exists. Optional failed/stalled assets no longer prevent worker installation. Recovery also appears for uncaught runtime errors after initial readiness. Authenticated requests remain excluded from caching, and account/learning storage is preserved. Cache, script, stylesheet and release identifiers are incremented to `phase2-2`. [3][4]
- **Verification completed:** `npm --prefix docs run test:ui` passed 15 tests, including missing external startup scripts, stalled navigation with/without a cached shell, optional-asset installation failure, post-ready exceptions, cloud loading and normal student navigation. `npm --prefix docs run build`, `npm --prefix docs run verify:build` (19 required runtime files), `node --check docs/sw.js`, and `git diff --check` passed. [5][6]
- **Verification limitation:** Cloud Browser could not initialize because its execution sandbox could not be disabled in the current environment. The user's physical phone has not been inspected. These fixes address demonstrated recovery weaknesses; they do not establish the precise phone-specific cause or measured mobile performance.
- **Publication:** prepared for GitHub/Vercel after the user's configured push authorization. Publication will be recorded in a subsequent timestamped entry after its result is observed.
- **Documentation:** added this log and repository instructions requiring future changes to include actual times, source/commit citations, test outcomes and remaining limitations. [7]

**Additional verification — 2026-12-08 12:31:36 UTC / 2026-12-08 18:31:36 Asia/Dhaka:** The unmodified newly built production bundle passed two DOM smoke tests: signed-out startup and offline reconnection, with no uncaught JavaScript errors. The readiness event follows actual screen insertion. These tests are added to CI after production build. [10]

## Earlier work — reconstructed from Git metadata

These are exact commit timestamps, not reconstructed work-session durations. The linked commits are the source of truth for each diff; no additional testing or physical-device validation is inferred from their titles.

- **2026-12-08 11:22:40 UTC / 2026-12-08 17:22:40 Asia/Dhaka** — [Align cloud migration version and record production verification](https://github.com/biswasitofficial-svg/Asikon/commit/d5d7f39ec05307fe48bcd7562c47d9076967a79d) (`d5d7f39`).
- **2026-12-08 11:21:10 UTC / 2026-12-08 17:21:10 Asia/Dhaka** — [Add compact Home overview, Android voice check-ins and teacher report sharing](https://github.com/biswasitofficial-svg/Asikon/commit/229a7c8a8bab4d21a7e22fa40318e815c5280c87) (`229a7c8`).
- **2026-12-08 09:59:50 UTC / 2026-12-08 15:59:50 Asia/Dhaka** — [Simplify chat with sidebar tools and navbar-sized message composer](https://github.com/biswasitofficial-svg/Asikon/commit/28dcf03daa987016b7e48e2aa267421436083bb4) (`28dcf03`).
- **2026-12-08 09:42:34 UTC / 2026-12-08 15:42:34 Asia/Dhaka** — [Prevent service worker activation from deadlocking page navigation](https://github.com/biswasitofficial-svg/Asikon/commit/cb45a86fed72b2448a0b39cad55f959533eae994) (`cb45a86`).
- **2026-12-08 09:38:15 UTC / 2026-12-08 15:38:15 Asia/Dhaka** — [Recover blank cached app independently of authentication startup](https://github.com/biswasitofficial-svg/Asikon/commit/08d50090f887975e01a9aee033ad22abdbbb547d) (`08d5009`).
- **2026-12-08 09:26:30 UTC / 2026-12-08 15:26:30 Asia/Dhaka** — [Fix blank app during cloud loading and session recovery](https://github.com/biswasitofficial-svg/Asikon/commit/6830abe273a1335ab8aeed32e3b5c2c55a3192e0) (`6830abe`).

The Home/voice/teacher-support implementation retained experimental risk predictions separately, added an Android development wrapper and approved-summary flow, and documented pending provider credentials, physical-device testing and genuine research validation. Current release gates and submission gaps are tracked separately. [8][9]

## Engineering citations

1. [Startup HTML and independent watchdog](docs/index.html).
2. [Application shell and readiness events](docs/src/main.js).
3. [Service-worker request deadlines, installation and navigation fallbacks](docs/sw.js).
4. [Bootstrap error recovery](docs/bootstrap.js) and [account-preserving refresh page](docs/recover.html).
5. [Startup/recovery regression tests](tests/startup_recovery.test.mjs) and [student interaction tests](tests/phase1-ui.test.mjs).
6. [Production build](docs/build.mjs), [runtime output verification](docs/verify-build.mjs) and [test commands](docs/package.json).
7. [Repository development instructions](AGENTS.md).
8. [Product implementation/release checklist](docs/IMPLEMENTATION_CHECKLIST.md).
9. [Research submission checklist](research_protocol/SUBMISSION_CHECKLIST.md).

10. [Production-artifact startup tests](tests/production_startup.test.mjs) and [CI checks](.github/workflows/phase1-checks.yml).

11. [Memory-only navigation cache](docs/src/route-cache.js).
12. [Cache lifecycle tests](tests/route_cache.test.mjs) and [delayed navigation/profile interaction tests](tests/phase1-ui.test.mjs).

## 2026-12-11 10:37 UTC / 2026-12-11 16:37 Asia/Dhaka — Refined chat composer and search inputs

- Preserved the latest two-row chat composer layout, removed its outer border and input focus outline, and kept the charcoal surface with subtle elevation. Improved focus feedback on composer actions without adding a ring to the text field. Search inputs now use the same borderless charcoal treatment.
- `npm run build`, `npm run verify:build` (31 required files present), and `git diff --check` passed. Physical Android keyboard validation remains pending.
