## 2026-12-12 02:25:14 UTC / 2026-12-12 08:25:14 Asia/Dhaka — Make Chat readiness reflect quota backend configuration

- **Request/problem:** the Chat UI could report a provider as connected even when the required Supabase service-role secret was missing, although the first chat request would fail during quota reservation.
- **Change:** Worker and Vercel `GET /api/ai-chat` readiness now requires both a configured provider/model and `SUPABASE_SERVICE_ROLE_KEY`; the response separately reports provider and quota configuration booleans. The Chat page continues to use its existing `configured` field, so it displays the disconnected state until both dependencies are present. Added regression coverage for both cases and documented the requirement.
- **Affected paths:** `docs/worker.mjs`, `docs/api/ai-chat.js`, `tests/free_ai.test.mjs`, `docs/DEPLOYMENT.md`, `DEVELOPMENT_LOG.md`.
- **Verification:** GitHub Actions run [#48919066768](https://github.com/biswasitofficial-svg/Asikon/actions/runs/48919066768) completed successfully. `cd docs && npm test` passed; `cd docs && npm run build` passed; Worker runtime config regression, PostgreSQL policies/transactions/account isolation, student UI, unified Chat, research workspace, browser/server syntax checks all passed; `python -m unittest discover -s tests` passed; frozen OULAD export and synthetic scorer smoke test passed. The readiness test verifies the authenticated Worker status endpoint with mocked Supabase Auth. Live Supabase migrations and SQL privilege checks passed. No live Cloudflare deployment or real provider response was performed.
- **Remaining limitation:** Cloudflare must still receive the `SUPABASE_SERVICE_ROLE_KEY` Worker Secret and deploy the feature branch Preview. The Supabase AI schema and privilege hardening migrations have already been applied and verified on the connected Asikon project.
- **Immutable commits:** Worker `721919a26e349cf5900562d9ddc878b669391687`; Vercel handler `c12f43ac8c8a54e8d863555bd8f7f03d42005af5`; status test `75682511bec9e3e456fd53c0bfae08217f0d35a3`; deployment docs `118a19b18d263645664b9f0777af1b4afae8c35d`.

## 2026-12-12 02:23:54 UTC / 2026-12-12 08:23:54 Asia/Dhaka — Enable free Workers AI and apply hardened Asikon AI schema

- **Request/problem:** make the existing Chat Tutor use a free Cloudflare-hosted model rather than remain in the disconnected state.
- **Application/config change:** configured `WORKERS_AI_MODEL=@cf/zai-org/glm-4.7-flash` in `docs/wrangler.jsonc`, retaining the existing `AI` binding, Gemini/Groq optional fallback order and daily quota defaults. Documented the default and added Wrangler configuration regression coverage.
- **Database change:** applied `20261212000100_asikon_ai_research` and corrective `20261212000200_asikon_ai_privilege_hardening` to Supabase project `howlgoylhbuorzlojpaj`. Confirmed `asikon_ai_usage`, `asikon_research_consent`, `asikon_research_logs`, and `asikon_concept_predictions` exist with RLS enabled. Tightened consent grants so authenticated users cannot update the pseudonymous `study_id`; only service_role can execute the quota reservation RPC. Removed broad teacher-review policies to preserve existing verified-teacher/report-linked authorization. Revoked direct API execution on the trigger-only provenance function.
- **Live database verification:** SQL privilege query confirmed authenticated/anon cannot execute `asikon_reserve_ai_usage`; service_role can. Authenticated/anon cannot execute the provenance trigger function; service_role can. Authenticated can call the participant-scoped withdrawal RPC; anon cannot. Column privilege check confirmed participants cannot update `study_id`. Supabase security advisors no longer report the new quota RPC or trigger function as public/authenticated-executable. Remaining warnings include existing application SECURITY DEFINER functions, the intentionally participant-callable withdrawal function, and disabled leaked-password protection; no broad cleanup was made here.
- **Affected paths:** `docs/wrangler.jsonc`, `docs/DEPLOYMENT.md`, `tests/free_ai.test.mjs`, `supabase/migrations/20261212000100_asikon_ai_research.sql`, `supabase/migrations/20261212000200_asikon_ai_privilege_hardening.sql`, `DEVELOPMENT_LOG.md`.
- **Verification commands:** GitHub Actions `npm test`, `npm run build`, PostgreSQL/UI regression suites and `python -m unittest discover -s tests` are tracked in the latest PR workflow; the new run is pending. Live Supabase migration and privilege checks passed. No Cloudflare Worker request or real model response has been tested.
- **Remaining release gates:** configure `SUPABASE_SERVICE_ROLE_KEY` as a Cloudflare Worker Secret in Preview and Production; deploy the feature branch to Cloudflare Preview and test with a disposable account. No Cloudflare credentials are available in this session, so the Worker was not deployed. Teacher-facing blinded comparison UI remains incomplete. No ethics approval or real-student study is claimed.
- **Immutable commits:** model config `5cf07e0438e10072d52d81730927968388838c6f`; schema hardening `96d2c929b36bd71386e6d625c2877d1338378143`, `8431145928e1a3dde3921794631d0f318f3832ab`, `db4fa811f309607eace233e089e611953ce7797e`; test coverage `d5d350ce9eff11912d0d47edbe74d7f2aa9c137f`.

## 2026-12-12 02:18:57 UTC / 2026-12-12 08:18:57 Asia/Dhaka — Enable Workers AI as the ready default for Chat

- **Request/problem:** after Wrangler provider/quota defaults were synced, Chat still could not report a ready AI provider because `WORKERS_AI_MODEL` was missing. The configured `AI` binding alone is insufficient; the gateway needs a text-generation model ID.
- **Change:** set `WORKERS_AI_MODEL=@cf/zai-org/glm-4.7-flash` in `docs/wrangler.jsonc`. Cloudflare documents this as a multilingual text-generation model and lists it as available on Workers Free. It uses the existing `AI` binding and needs no Gemini/Groq API key. Added a regression test that parses Wrangler config and checks the binding, provider order, model and quota defaults. Updated deployment docs with the selected default and optional Gemini/Groq fallback setup.
- **Affected paths:** `docs/wrangler.jsonc`, `docs/DEPLOYMENT.md`, `tests/free_ai.test.mjs`, `DEVELOPMENT_LOG.md`.
- **Verification:** config and test changes committed; GitHub Actions verification is pending. No real Worker invocation or production deployment has been performed.
- **Required external release gate:** Cloudflare deployment must include `SUPABASE_SERVICE_ROLE_KEY` as a Worker Secret, and the additive migration `supabase/migrations/20261212000100_asikon_ai_research.sql` must be applied to the target Supabase project before chat quota reservation can work. The repository's CI does not apply production migrations. Configure the secret in both Preview and Production if both are used. Gemini/Groq credentials are optional; Workers AI is the configured default.
- **Immutable commits:** Wrangler model `5cf07e0438e10072d52d81730927968388838c6f`; config test `270004ca09a80ca417fb167f4296375eafce7b89`; deployment docs `fdd9453957e5a6b7783d828a1e9af40a40fd96b2`.

## 2026-12-12 02:14:42 UTC / 2026-12-12 08:14:42 Asia/Dhaka — Sync Cloudflare AI runtime defaults in Wrangler

- **Request/problem:** the deployed Cloudflare Worker showed “AI service is not connected” because the Wrangler source configuration did not explicitly declare the new free-provider order and daily quotas. The existing `AI` binding was already present, but model IDs and provider credentials remain runtime configuration.
- **Change:** added `LLM_PROVIDERS=gemini,groq,workers-ai`, `AI_DAILY_CHAT_LIMIT=40`, and `AI_DAILY_VOICE_MINUTES=15` to `docs/wrangler.jsonc`. Updated `docs/DEPLOYMENT.md` with the corresponding source-of-truth table, provider secret commands, required model-ID variables, and separate Preview/Production configuration guidance. No API keys or guessed model identifiers were added to Git.
- **Affected paths:** `docs/wrangler.jsonc`, `docs/DEPLOYMENT.md`, `DEVELOPMENT_LOG.md`.
- **Verification:** `docs/wrangler.jsonc` parsed successfully with `JSON.parse` (the current file contains no comments and is valid JSON-compatible JSONC); confirmed the `AI` binding and the three new variables are present. GitHub Actions run 48917967640 was observed in progress; its final result is not yet available. No Cloudflare deployment was triggered from this change.
- **Important limitation:** this configuration declares the provider order and quota defaults; it does **not** connect a provider by itself. In Cloudflare Worker → Settings → Variables and Secrets, configure at least one complete provider pair: Gemini (`GEMINI_API_KEY` Secret + `GEMINI_MODEL` Variable), Groq (`GROQ_API_KEY` Secret + `GROQ_MODEL` Variable), or Workers AI (`WORKERS_AI_MODEL` Variable; the `AI` binding already exists). Also configure `SUPABASE_SERVICE_ROLE_KEY` as a Secret for quota RPCs. Set these separately for Preview and Production. Do not share or commit secret values.
- **Immutable config commit:** `4e699dc0213e6bffb5065d9828f1aba6217847ad`; deployment documentation commits: `1f5436e07e896b9b429a8125b3e44f53cbbdc730`, `e602a51816d4d0f7f9d6bc99797583706d127a`.

## 2026-12-11 18:49:08 UTC / 2026-12-12 00:49:08 Asia/Dhaka — Free AI gateway, in-chat browser voice and ethics-gated research foundation

- **Request/problem:** reduce paid AI dependence while preserving Asikon's existing Chat destination; add a browser speech call flow, server-enforced daily quotas, concept-level prediction records and a carefully consent-gated research plan.
- **Repository review:** read `AGENTS.md`, `README.md`, `research_protocol/SUBMISSION_CHECKLIST.md`, `evaluation/Run_Status.md`, and `thesis/Thesis_Draft.md` before edits. Created feature branch `feat/free-ai-voice-research-pipeline`; did not change `main`.
- **AI gateway:** added [shared provider gateway](docs/lib/llm.mjs), [versioned tutor prompt](docs/lib/tutor-prompt.mjs), provider fallback and a 15-second timeout (including Workers AI), latest-eight-message context and 400-token output cap. Worker and Vercel AI handlers now use it. Gemini, Groq, Workers AI and optional OpenAI are environment-configured; no keys/model identifiers are embedded in source. The server-only quota RPC enforces daily chat turns and minute-metered browser voice usage. Duplicate chat retries do not consume another chat turn.
- **Voice:** added a full-screen call mode inside the existing [Chat page](docs/src/main.js), with Web Audio analyser animation, timer, mute/end controls, live captions and SpeechRecognition → text gateway → speechSynthesis loop. Recognition is paused while Asikon speaks; leaving Chat/backgrounding stops capture. The app sends recognized text, not audio, to Asikon. Browser speech services may independently process audio under their own terms. Paid OpenAI Realtime remains optional.
- **Research foundation:** added fixed-parameter BKT and Laplace running-rate utilities, pre-answer prediction rows for practice/check-in concepts, and low-mastery concept context for the tutor. Added a consent flag, explicit consent/withdrawal controls, pseudonymous study IDs, provider/model/prompt/reply/signal metadata, an additive Asikon migration, and a frozen OULAD scorer. The OULAD model is UK distance-learning trained and is not validated for Asikon; only a neutral revision offer is shown. Added a serialization script for the existing day-28 Logistic Regression; its JSON export has **not** yet been generated or enabled because the repository model artifact could not be executed in this environment.
- **Protocol/thesis:** added [four-study ethics protocol](research_protocol/STUDY_PROTOCOL.md), synthetic CSV analysis and Python/JS scoring parity scripts/tests; updated the thesis Future Work and submission checklist. Existing benchmark numbers and research assets were not changed. No CoMTA fitting/training was performed.
- **Affected paths:** `docs/lib/llm.mjs`, `docs/lib/tutor-prompt.mjs`, `docs/lib/voice-loop.mjs`, `docs/lib/concept-tracking.mjs`, `docs/lib/early-support-scorer.mjs`, `docs/worker.mjs`, `docs/api/ai-chat.js`, `docs/src/main.js`, `docs/src/pilot-call.js`, `docs/phase1.css`, `docs/wrangler.jsonc`, `docs/package.json`, `docs/DEPLOYMENT.md`, `supabase/migrations/20261212000100_asikon_ai_research.sql`, `scripts/export_day28_lr.py`, `scripts/score_early_support.py`, `scripts/analyze_study.py`, `tests/free_ai.test.mjs`, `tests/test_study_analysis.py`, `tests/test_research.py`, `.github/workflows/phase1-checks.yml`, `research_protocol/STUDY_PROTOCOL.md`, `research_protocol/SUBMISSION_CHECKLIST.md`, and `thesis/Thesis_Draft.md`.
- **Verification commands requested:** `cd docs && npm test && npm run build`; `python -m unittest discover -s tests`. **Observed result:** PASS in GitHub Actions run [#377](https://github.com/biswasitofficial-svg/Asikon/actions/runs/48851150588): `npm test` passed; `npm run build` passed; Python unittest discovery passed (6 tests). Frozen OULAD day-28 model JSON export and synthetic scorer smoke test also passed. Browser/Worker syntax checks, existing UI regression suites and PostgreSQL regression suite passed. The sandbox itself could not clone due GitHub DNS resolution, so verification was run through the connected repository's PR CI.
- **Remaining limitations:** migration not applied to any Supabase database; provider credentials and actual provider failover not live-tested; OULAD JSON is generated in CI but not committed as a repository artifact or enabled in a runtime environment; teacher-review provenance is auto-filled by SQL when a reply ID is supplied, but teacher-facing reply selection and the blinded two-free-model pairing/rating UI remain incomplete. Consent withdrawal and quota behavior are exercised in a PGlite migration test. No ethics approval, real-student data, teacher reviews, learning-outcome evidence or physical-phone voice test exists. Browser SpeechRecognition availability/privacy differs by device and browser. No production deployment was performed. PR [#34](https://github.com/biswasitofficial-svg/Asikon/pull/34) remains a draft pending the remaining teacher-review workflow and operational review.
- **Immutable implementation references:** [shared gateway](https://github.com/biswasitofficial-svg/Asikon/commit/69d1ef26c41b797b50849edcbeefd48f5c1e07bf), [Worker quota/scorer integration](https://github.com/biswasitofficial-svg/Asikon/commit/8abc4f1ace95f48f6d20699bec961e4d02e26cb1), [Chat voice and consent controls](https://github.com/biswasitofficial-svg/Asikon/commit/43bcdbd5f49d07c717c04f69d882dc6ff3d451df), [migration security](https://github.com/biswasitofficial-svg/Asikon/commit/aa24aefb2b4f5bf0dbcbcf8dae1936368afbc49f), [CI commands](https://github.com/biswasitofficial-svg/Asikon/commit/7d57e16d3da54a243272c67d6ceedc08e5d1cb7c).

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
