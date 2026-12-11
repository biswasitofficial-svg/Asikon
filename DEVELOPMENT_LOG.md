## 2026-12-11 — Normalize mobile tap targets

- **Finding:** several active mobile controls were sized 39–43px, including Chat composer actions, drawer tools/close, Profile shortcuts/tabs and More tabs.
- **Fix:** raised those interactive targets to at least 44px; decorative icons were left unchanged.
- **Safety:** no navigation destinations, data behavior, API calls or account records changed.
- **Affected paths:** `docs/phase1.css`, `tests/student_navigation.test.mjs`.
- **Verification:** added static regression assertions for the minimum-size rules; full CI and physical-device verification are still pending.

## 2026-12-11 — Add a mobile recovery path for blocked voice audio

- **Finding:** mobile browsers can reject remote audio autoplay. The call status previously told students to tap Resume audio, but the call UI had no such control.
- **Fix:** expose a 48px Resume audio action only after playback is blocked; retry playback from the student's tap and hide the action after playback succeeds or the call ends.
- **Safety:** existing call transport, microphone permission flow, account data, approved-summary behavior and routes remain unchanged.
- **Affected paths:** `docs/src/voice.js`, `docs/src/main.js`, `docs/phase1.css`, `tests/voice.test.mjs`, `tests/phase1-ui.test.mjs`.
- **Verification:** added a regression test for blocked autoplay and successful user-gesture recovery; GitHub Actions will run the full existing suite after this commit.

## 2026-12-09 19:16 UTC / 2026-12-10 01:16 Asia/Dhaka — Match the Profile page to the monochrome activity-dashboard reference

- **Request:** apply the supplied mobile Profile reference to Asikon while retaining the existing authenticated student profile and learning features.
- **Profile hero:** changed the cover to a monochrome mountain silhouette, centered the circular avatar and student identity, and used a neutral black/grey treatment with warm orange accents. The avatar is visually grayscale in the hero only; the stored photo is not modified.
- **Navigation:** reduced the visible Profile segmented control to Learning, Statistics and Activity. About and Settings remain reachable from the cover action buttons; existing Learning shortcuts, personal details, profile settings, private avatar upload/removal, export, delete and sign-out controls remain available.
- **Statistics:** added progress rings for today's saved focus time, task completion and practice accuracy. Added an eight-week activity trend with Top activity, Best day and average activity per week. All values are derived from saved account records; no workout, sleep or step metrics were introduced.
- **Release:** updated the build identifier to `phase2-10`.
- **Affected paths:** `docs/src/main.js`, `docs/phase1.css`, `docs/build.mjs`, `tests/phase1-ui.test.mjs`, `tests/student_navigation.test.mjs`, `DEVELOPMENT_LOG.md`.
- **Verification:** GitHub Actions final run [48383725824](https://github.com/biswasitofficial-svg/Asikon/actions/runs/48383725824) completed successfully on the final code commit. `npm ci`, `npm run build`, production-output verification (27 required files), `npm run test:production-startup` (2/2), `npm run test:cloudflare` (7/7), `npm run test:database` (4/4), `npm run test:ui` (19/19), navigation regression checks, model parity (48 cases across three models; max error 1.7041821920305011e-7), legacy Logistic Regression parity (48 cases; max error 1.1102230246251565e-16), research workspace checks (9 views and 4 feedback decision cases), and browser/serverless syntax checks all passed.
- **Preview/deployment:** A final follow-up keeps the Learning segment selected when the My Learning shortcut opens; the complete CI suite passed again. Vercel preview is Ready at [Asikon preview](https://asikon-git-chat-page-call-sidebar-8ddc82-biswasitofficial-4716.vercel.app) (deployment [DJw7Bh7S9mMLLc4D9UyufdTVfL7X](https://vercel.com/biswasitofficial-4716/asikon/DJw7Bh7S9mMLLc4D9UyufdTVfL7X)). Cloudflare's preview for final code commit 06a0ac5 finished Failed / Not deployed and supplied no preview URL. The follow-up docs-only commit was also verified by GitHub Actions. No production deployment or merge was performed; physical-device rendering remains unverified.
- **Data safety:** no database schema, Supabase credentials, learner records or research results were changed.

## 2026-12-09 13:40 UTC / 2026-12-09 19:40 Asia/Dhaka — Restore focused Chat header, Asikon sidebar and direct blue call UI

- **Request:** keep the existing Chat page layout and message composer unchanged; move the left menu control slightly left and the right call control slightly right for a balanced header; use the supplied side-menu layout adapted to Asikon's actual Home, Learning, Chat and More destinations; open the sidebar by tapping the menu or swiping right from the left edge, and close it by tapping outside/close or swiping left inside it; open the call screen directly from the right phone button without an extra in-app microphone-consent/start screen.
- **Chat header:** changed only the Chat header's right-side action to the call button in every Chat mode, and used a three-column grid so the menu, centered Asikon title and call control remain symmetric. The conversation canvas, AI composer, bottom navigation and other routes are unchanged.
- **Sidebar:** retained the app's Learning tools, conversation history, New, Search and Settings actions; arranged the four existing Asikon destinations in their actual navigation order and removed the duplicate Learning Space shortcut. Applied a darker, blurred drawer treatment based on the supplied reference. Swipe detection now starts within 48 CSS pixels of the left edge and uses a 68-pixel horizontal threshold.
- **Call screen:** replaced the in-app consent/start panel with the supplied full-screen blue call layout and Speaker, End and Mute controls. The screen uses the existing Asikon app icon and name rather than introducing Dot branding. The phone-button click opens the modal and starts the existing voice session; the existing authenticated voice API, audio transport, timer, mute/speaker controls and approved-summary flow remain in place.
- **Microphone permission limitation:** a website cannot silently grant Android/Chrome microphone permission at app startup. If permission has not already been granted, the browser's own microphone permission prompt is still controlled by the user agent on the first call. No separate Asikon permission screen is shown.
- **Affected paths:** `docs/src/main.js`, `docs/phase1.css`, `tests/student_navigation.test.mjs`, `DEVELOPMENT_LOG.md`.
- **Verification status:** source-level regression assertions updated; build, full test suite, Cloudflare deployment and physical-device rendering are pending. No Vercel deployment was requested or initiated.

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
