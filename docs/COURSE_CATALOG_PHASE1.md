# Asikon course catalog — Phase 0 audit and Phase 1 foundation

**Status:** Phase 1 implementation prepared on feat/learning-course-engine-2026-12-10. No production deployment has been performed.

## Existing architecture and integration points

- The authenticated student app is a vanilla-JavaScript application bundled from docs/src/main.js into phase1.js; shared Supabase access and route snapshots live in docs/src/cloud.js.
- The current Learning route already supports personal asikon_courses and asikon_topics, practice, notes, open-resource bookmarks and a private document library.
- The existing asikon_resources table and asikon-private-library storage bucket are for student-owned private files. They are not repurposed as the public catalog.
- Verified instructors are already represented by asikon_teachers; verification is administrator-managed.
- The Vercel app root is docs/. Cloudflare Worker assets are built from docs/dist/; generated bundles are not source files and must not be edited directly.
- Existing personal course/topic data, chat, practice, voice, teacher-review and research assets remain separate.

## Phase 1 schema

Migration: supabase/migrations/20261210025955_asikon_course_catalog_foundation.sql

| Area | New tables |
|---|---|
| Roles | asikon_platform_roles |
| Category hierarchy | asikon_course_categories, asikon_course_category_localizations, asikon_course_subcategories, asikon_course_subcategory_localizations |
| Public catalog | asikon_platform_courses, asikon_course_localizations, asikon_course_skills, asikon_course_prerequisites, asikon_course_instructors |
| Curriculum | asikon_course_modules, asikon_course_module_localizations, asikon_course_topics, asikon_course_topic_localizations, asikon_course_lessons, asikon_course_lesson_localizations |
| Curated resources | asikon_learning_resources, asikon_learning_resource_localizations, asikon_course_resource_tags |
| Audit | asikon_course_audit_log |

Bengali and English are separate locale rows, not a forced translation. Resource metadata records type, provider, URL, access model, language, difficulty, estimated time, rights/licence note, author, review date and publication status. Only HTTP(S) links are accepted. Price fields use integer poisha and are metadata only; this phase does not implement checkout or payment entitlement.

No course, category, instructor, resource, rating or learner sample content is fabricated or seeded. Existing verified teachers are imported as instructor role rows in the new role table; the existing teacher records are not changed.

## RLS permission matrix

| Capability | Student (implicit role) | Instructor | Reviewer | Admin |
|---|---|---|---|---|
| Read active categories/subcategories | Yes | Yes | Yes | Yes, including inactive |
| Read public published courses | Yes | Yes | Yes | Yes |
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

All catalog and curriculum tables have RLS enabled. Role assignment is database-controlled; the browser cannot grant itself instructor/admin status. Existing verified instructors receive instructor capability through a one-time insert into the new asikon_platform_roles table. Admin role grants are reserved for a privileged service-role operation.

## Compatibility and migration risks

- The migration is additive. It does not rename, drop, truncate, or alter asikon_courses, asikon_topics, asikon_resources, profiles, messages, attempts, check-ins, storage buckets, or other applications' tables.
- Public catalog tables use distinct asikon_platform_* / asikon_course_* names to avoid collision with personal study records.
- Course ownership is assigned automatically when an instructor creates a draft. Course staff access is scoped by asikon_course_instructors.
- Instructors cannot publish their own courses or resources. Admin publication is required.
- Public course/resource reads are restricted to published records. Draft content is visible only to assigned course staff and the owner.
- Category deletion is constrained by foreign keys when courses depend on that category.
- No payment flow is introduced. Stored price fields do not grant access or represent a completed payment.
- No real learner records are collected by a public static deployment. Authenticated student data remains behind the existing API/Supabase RLS model.

## Verification plan

- PostgreSQL/PGlite regression test: tests/course_catalog.test.mjs.
- The test checks additive compatibility with legacy personal course/topic tables, verified-teacher role import, role self-escalation denial, draft/public visibility, instructor-vs-admin publication, bilingual curriculum/resource rows, external URL validation and audit-log visibility.
- The database suite includes the new test through docs/package.json.
- Existing CI continues to run the production bundle build, bundle verification, startup, Cloudflare Worker, database isolation, UI, navigation, research and syntax suites.
- Physical Cloudflare Preview deployment and mobile UI behavior must be verified separately; a passing GitHub build is not evidence of a successful Cloudflare deployment.

## Deliberately deferred to later phases

- Phase 2: Learning → Course Catalog UI, category navigation, filters, course detail and curriculum/resource views.
- Phase 3: Student mobile Add Course, private custom courses, personal modules/topics/resources and publication suggestions.
- Phase 4: diagnostic, roadmap, daily logs, reflections and adaptive progress.
- Phase 5: 15-minute mentorship, topic-aware AI/instructor conversation, approved summaries and mentor dashboard.
- Phase 6: quizzes, assessments, project submissions, rubrics and reviews.
- Phase 7: one verifiable course certificate with Pass/Merit/Distinction on the same certificate.
- Phase 8: free enrollment and audited pricing/offer rules; paid checkout only after payment provider and webhook verification.
- Phase 9: populate requested Computer Science & Technology categories/courses as Draft or Planned; publish only after real curriculum and resource review.
- Phase 10: accessibility, security, two-account isolation, mobile, preview and deployment verification.

This milestone intentionally completes the database foundation before the public catalog UI. It does not claim that the Learning interface or later roadmap/mentorship/assessment features are already live.
