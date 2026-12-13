# Asikon course catalog — Phase 0 audit and Phase 1 foundation

**Status:** The existing Supabase Free project contains 12 categories and 123 public planned courses with 246 Bengali/English localizations; zero courses are published. The planned-course / Coming Soon UI enhancement was merged to `main` (PR #31, commit `7cf1042`) and the Cloudflare Workers production build completed successfully (version `e84d7479-0824-4628-b3f7-6d84f03720f9`). Production URL: https://asikon.asikon.workers.dev. Android smoke test remains pending.

## Course Catalog v2 — prepared for review

The feature/course-catalog-v2 branch applies the 2026-12-13 handoff package as a separate reviewable change:

- The 12-category taxonomy is expanded to 13 active categories by splitting UI/UX Design and Game Development; the old combined category remains inactive, not deleted.
- The 123 legacy course slugs map to 89 canonical courses. Sixty legacy slugs receive redirects and their original course rows remain archived for compatibility.
- Every canonical course receives a subcategory, the supplied English/Bangla title, level and sort order. New canonical rows remain public and planned; existing canonical course IDs and curriculum links are preserved.
- Existing enrollments and unique course-open engagement rows are moved only where target uniqueness allows. Duplicate learner rows are retained rather than deleted.
- Resource metadata gains additive price, role, roadmap order, quality and external sheet-key fields. Free and paid resources are supported; this does not add checkout or payment entitlement.
- resources/catalog/index.json is remapped to 89 canonical slugs, retaining all 123 legacy source slugs in merged_from and merging existing language-separated resources without duplicate URLs.

**Release boundary:** The migration is prepared on feature/course-catalog-v2 for Pull Request review. It has not been applied to the production Supabase project, and the branch has not been merged or deployed. The PR's CI and database/UI regression results are the release gate. Prompt 2 resource research and Prompt 3 Google Sheet synchronization remain separate follow-up phases.

## Existing architecture and integration points

- The authenticated student app is a vanilla-JavaScript application bundled from docs/student-app/src/main.js into phase1.js; shared Supabase access and route snapshots live in docs/student-app/src/cloud.js.
- The current Learning route already supports personal asikon_courses and asikon_topics, practice, notes, open-resource bookmarks and a private document library.
- The existing asikon_resources table and asikon-private-library storage bucket are for student-owned private files. They are not repurposed as the public catalog.
- Verified instructors are already represented by asikon_teachers; verification is administrator-managed.
- The Vercel app root is docs/. Cloudflare Worker assets are built from docs/dist/; generated bundles are not source files and must not be edited directly.
- Existing personal course/topic data, chat, practice, voice, teacher-review and research assets remain separate.

## Phase 1 schema

Migration: supabase/migrations/20261210045853_asikon_course_catalog_foundation.sql

| Area | New tables |
|---|---|
| Roles | asikon_platform_roles |
| Category hierarchy | asikon_course_categories, asikon_course_category_localizations, asikon_course_subcategories, asikon_course_subcategory_localizations |
| Public catalog | asikon_platform_courses, asikon_course_localizations, asikon_course_skills, asikon_course_prerequisites, asikon_course_instructors |
| Curriculum | asikon_course_modules, asikon_course_module_localizations, asikon_course_topics, asikon_course_topic_localizations, asikon_course_lessons, asikon_course_lesson_localizations |
| Curated resources | asikon_learning_resources, asikon_learning_resource_localizations, asikon_course_resource_tags |
| Audit | asikon_course_audit_log |

Bengali and English are separate locale rows, not a forced translation. Resource metadata records type, provider, URL, access model, language, difficulty, estimated time, rights/licence note, author, review date and publication status. Only HTTP(S) links are accepted. Price fields use integer poisha and are metadata only; this phase does not implement checkout or payment entitlement.

No course curriculum, module, lesson, resource, rating or learner sample content is fabricated. The 123 planned course-title records are imported directly from Section 9 of the Master Prompt, each with an English and Bengali title/summary and a Coming Soon status. No price, enrollment or assessment is enabled. Existing verified teachers are imported as instructor role rows in the new role table; the existing teacher records are not changed.

## Phase 2 Learning UI — merged into main

- The Learning → Courses view now opens a bilingual course catalog by default, rather than the legacy personal-course list.
- Students can browse the Computer Science & Technology category taxonomy, search categories/courses, filter public planned/published courses by level/language, and open a course detail page. Planned cards display Coming Soon, do not show a price, and clearly state enrollment is not open.
- Course detail reads localized overview, outcomes, prerequisites, ordered modules/topics/lessons and published resource links from the new catalog tables.
- The separate **My Courses** view preserves the existing personal `asikon_courses` / `asikon_topics` workflow, including Add a course and Add a topic. Existing records and practice navigation are not migrated or overwritten.
- Course language selection (English/Bengali) is remembered per signed-in user.
- Catalog reads are bounded and optional until the additive Supabase migration is applied. If the new catalog tables are absent, the UI shows the planned category taxonomy and a clear migration-pending notice instead of breaking the existing Learning route.
- The category seed adds the 12 requested bilingual CS & Technology categories. A separate idempotent planned-course seed imports the 123 requested course titles from the Master Prompt as planned public records with 246 Bengali/English localizations; it does not create curriculum, resources, pricing or student records.
- Automated UI regression tests cover category navigation, bilingual course detail/curriculum/resources, migration-pending fallback, and preservation of personal courses.

**Release boundary:** The base Phase 2 UI and the 123 planned-course / Coming Soon enhancement are merged into `main` and deployed to the existing Cloudflare Worker. The catalog contains 12 categories, 123 planned course cards and zero published courses. Real curriculum, lessons and resources must be reviewed before an admin publishes a course.

## RLS permission matrix

| Capability | Student (implicit role) | Instructor | Reviewer | Admin |
|---|---|---|---|---|
| Read active categories/subcategories | Yes | Yes | Yes | Yes, including inactive |
| Read public planned/published course cards | Yes | Yes | Yes | Yes |
| Read private/draft course | No | Assigned course only | Assigned course only | Yes |
| Create catalog course | No in Phase 1 | Own private draft | No | Yes |
| Edit curriculum | No | Assigned course while draft/in review | No | Yes |
| Publish/archive course | No | No | No | Yes |
| Manage category taxonomy | No | No | No | Yes |
| Assign instructor/reviewer | No | No | No | Yes |
| Assign admin role | No | No | No | Service-role operation only |
| Read unpublished resource | No | Assigned course | Assigned course | Yes |
| Publish resource | No | No | No | Yes |
| Read course audit log | No | No | No | Yes |

All 20 new catalog tables have RLS enabled. Anonymous SELECT is not granted; authenticated access is governed by RLS. Role assignment is database-controlled; the browser cannot grant itself instructor/admin status. Existing verified instructors receive instructor capability through a one-time insert into the new asikon_platform_roles table. The initial platform-owner admin role was bootstrapped once through a privileged database operation. The four public RLS helper RPCs are SECURITY INVOKER wrappers; their SECURITY DEFINER implementations live in the non-exposed `asikon_private` schema.

## Compatibility and migration risks

- The migration is additive. It does not rename, drop, truncate, or alter asikon_courses, asikon_topics, asikon_resources, profiles, messages, attempts, check-ins, storage buckets, or other applications' tables. The existing owner's verified account was granted the initial admin role through a one-time privileged bootstrap; no account identifier is stored in this repository.
- Public catalog tables use distinct asikon_platform_* / asikon_course_* names to avoid collision with personal study records.
- Course ownership is assigned automatically when an instructor creates a draft. Course staff access is scoped by asikon_course_instructors.
- Instructors cannot publish their own courses or resources. Admin publication is required.
- Public planned/published course metadata is readable to authenticated students; planned entries contain only titles and preparation summaries. Curriculum and resources remain unpublished until review. Draft content is visible only to assigned course staff and the owner.
- Category deletion is constrained by foreign keys when courses depend on that category.
- No payment flow is introduced. Stored price fields do not grant access or represent a completed payment.
- No real learner records are collected by a public static deployment. Authenticated student data remains behind the existing API/Supabase RLS model.

## Verification plan

- PostgreSQL/PGlite regression test: tests/course_catalog.test.mjs.
- The test checks additive compatibility with legacy personal course/topic tables, verified-teacher role import, role self-escalation denial, draft/public visibility, planned-course student visibility, instructor-vs-admin publication, bilingual curriculum/resource rows, external URL validation and audit-log visibility. It also verifies the 123-course planned seed is idempotent.
- The database suite includes the new test through docs/package.json.
- Existing CI continues to run the production bundle build, bundle verification, startup, Cloudflare Worker, database isolation, UI, navigation, research and syntax suites.
- Cloudflare Preview deployment was confirmed by the Cloudflare GitHub integration, and the production Workers Build check completed successfully on the merged `main` commit. A real Android/mobile browser smoke test remains pending; a passing build alone is not proof of the full user journey.

## Deliberately deferred to later phases

- Phase 2: Learning Course Catalog UI, category navigation, search/filters, bilingual course detail and curriculum/resource views — merged and deployed to Cloudflare production. The Supabase schema and 123 planned course records are applied. Manual Android smoke testing and real curriculum/resource authoring remain.
- Phase 3: Student mobile Add Course, private custom courses, personal modules/topics/resources and publication suggestions.
- Phase 4: diagnostic, roadmap, daily logs, reflections and adaptive progress.
- Phase 5: 15-minute mentorship, topic-aware AI/instructor conversation, approved summaries and mentor dashboard.
- Phase 6: quizzes, assessments, project submissions, rubrics and reviews.
- Phase 7: one verifiable course certificate with Pass/Merit/Distinction on the same certificate.
- Phase 8: free enrollment and audited pricing/offer rules; paid checkout only after payment provider and webhook verification.
- Phase 9: requested Computer Science & Technology categories and all 123 initial course titles are populated as Planned; publish only after real curriculum and resource review.
- Phase 10: accessibility, security, two-account isolation, mobile, preview and deployment verification.

This milestone completes the catalog database foundation, 123 planned-course records and Coming Soon UI deployment. Android smoke testing, real curriculum/resource authoring and later roadmap/mentorship/assessment/project/certificate features remain outstanding.
