# Asikon repository status reconciliation

**Audit date:** 2026-12-15  
**Baseline:** `main` at `0135bad30c8cb82996de7fef465bb2acc2ddd7c5`  
**Purpose:** Reconcile repository PRs/issues and current implementation status. This is a status document, not a claim that all product acceptance criteria have been met.

## Status meanings

- **Complete on main:** merged implementation exists and current automated checks cover the relevant behavior. Real-user/device verification may still be open.
- **In progress:** useful implementation exists but acceptance criteria remain unmet.
- **Blocked / deferred:** needs an owner decision, staging environment, external account access or physical-device test.
- **Superseded / not planned:** a newer implementation is authoritative or the requested scope is not part of the approved first release.

## Active work

| Work | GitHub | Status | Remaining gate |
|---|---|---|---|
| Tutor reply persistence guard | [PR #63](https://github.com/biswasitofficial-svg/Asikon/pull/63) | In progress; CI passed | Worker production deploy and authenticated AI reply/save smoke test. Production migration 20261215103641 is already applied; never replay it. |
| Course Catalog v2 | [PR #51](https://github.com/biswasitofficial-svg/Asikon/pull/51) | In progress; CI passed | Separate staging Supabase project, apply/verify migration there, check 13 categories, 43 subcategories, 89 canonical courses, 60 redirects, legacy archive and enrollment preservation. |
| Learning-loop UI/state | [PR #59](https://github.com/biswasitofficial-svg/Asikon/pull/59) | In progress; CI passed; depends on #51 branch | Rebase/rebuild from latest main after catalog decision. Still needs placement diagnostic, evidence-based mastery, adaptive tomorrow plan and course-scoped 15-minute check-in. Migration not production-applied. |
| Free Android turn-based voice | [PR #58](https://github.com/biswasitofficial-svg/Asikon/pull/58) | Candidate; automated checks and Android build passed | Refresh against main and physical-device testing: Bangla/English, permission denial, speaker route, interruptions, 15-minute cap and summary persistence. |
| Custom domain | [PR #56](https://github.com/biswasitofficial-svg/Asikon/pull/56) | Deferred | Confirm asikon.com vs ashikon.com, then create a fresh scoped PR. Keep existing Vercel and workers.dev URLs. |

## Closed / superseded requests

| Work | GitHub | Disposition |
|---|---|---|
| Legacy mobile QA branch | [PR #33](https://github.com/biswasitofficial-svg/Asikon/pull/33) | Closed: targets pre-PR-#50 paths. Port any still-needed edge-swipe/composer fixes onto current modules as a separate task. Existing visualViewport and settings shortcut are already in main. |
| Full-screen incoming-call activity and microphone foreground service | [PR #52](https://github.com/biswasitofficial-svg/Asikon/pull/52) | Closed as not planned for first release. Keep scheduled check-ins notification-only; full-screen call intents are restricted by Google Play. |
| Earlier Cloudflare migration, Vercel AI, profile/navigation, domain and voice proposals | PRs #13, #15, #20, #23, #27, #28, #34, #35, #43, #46, #47, #48 and other already-closed superseded PRs | Retain history/branches as references; do not merge stale duplicate implementations. Useful test cases may be ported to current modules when justified. |

## Umbrella issues

- [Issue #1](https://github.com/biswasitofficial-svg/Asikon/issues/1) remains open as the production-readiness umbrella. Current main contains the Cloudflare student app, Supabase-backed account data, catalog/details/Library, server-side AI provider fallback, guided voice foundation and separate research workspace. Remaining gates include authenticated live chat/persistence, two-account isolation and cross-device checks, adaptive learning loop, device QA, privacy/consent and operational release review, and real-student research validation.
- [Issue #29](https://github.com/biswasitofficial-svg/Asikon/issues/29) is closed as completed for its Phase 0 audit and additive catalog foundation. The equivalent audit/schema/RLS deliverable is `docs/COURSE_CATALOG_PHASE1.md`; this does not mark later roadmap, mentorship or assessment phases complete.

## Merged work — implementation present on main

The 42 merged PRs are retained in GitHub history. Key delivered groups include:

- Student workspace, authentication/data foundations and navigation: PRs #2–12, #14, #16–26.
- Catalog foundation, marketplace and Library: PRs #30–32.
- Landing-page and routing work: PRs #36–45.
- AI gateway, app/landing separation and tutor status/persistence foundations: PRs #49–50, #53–55.
- Consent-gated free voice-turn engine: PR #57.
- Featured pilot, course details and enrollment-to-Library flow: PRs #60–62.

Merged means code is in main; it does not prove physical-device or real-account acceptance.

## Codebase organization findings

- Production student browser entry: `docs/student-app/src/main.js`; Cloudflare Worker: `docs/student-app/worker.mjs`.
- Landing page: `docs/landing-page/`; shared build/test tooling: `docs/`.
- Root `docs/api/` shims and `docs/student-app/api/` / `lib/` compatibility adapters are retained for Vercel compatibility; do not delete just because Cloudflare does not invoke them.
- `docs/student-app/student-app.js`, `student-core.mjs`, `student-app.css`, `student-extra.css` and root `docs/app.js`, `app.mjs`, `demo.js`, `parameters.js` are legacy/local-demo or research compatibility paths. They are explicitly documented or test-covered; do not remove until the exact runtime/build/test/research references and historical value have been checked.
- `docs/student-app/src/main.js` is still a large monolith (~3,000 lines). Split gradually only as a behavior-preserving, test-led task; do not combine with feature completion.
- Preserve `pilot/`, Python research, models, evaluation, thesis, figures and presentation assets. Do not delete research data or claim benchmark validation as real-student outcomes.

## Recommended execution order

1. PR #63 review → owner-approved merge/deploy → authenticated chat persistence smoke test.
2. Establish a separate staging Supabase project; verify PR #51 migration on staging.
3. Reconcile PR #59 on fresh main; implement the missing diagnostic/evidence/adaptive learning loop.
4. Reconcile PR #58 on fresh main; physical-device call test. Keep scheduled call invitation notification-only.
5. Port still-needed PR #33 mobile fixes to current source paths with tests.
6. Confirm custom domain spelling before Phase 2.1.
7. Only after core behavior stabilizes, split `main.js` into small modules, then consider TypeScript with owner approval.

## Safety boundary

No merge, production deploy, production migration, secret change, branch deletion or bulk source cleanup is authorized by this reconciliation. Do not remove branches or files solely because they are old; require reference/build/test verification first.
