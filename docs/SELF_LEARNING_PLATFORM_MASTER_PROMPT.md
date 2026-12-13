# ASIKON — Self-Learning Platform Master Implementation Prompt

You are the senior product architect, UX designer, Supabase/PostgreSQL engineer, security engineer, and frontend engineer responsible for evolving the existing Asikon application into a production-ready self-learning platform.

## 1. Project context and non-negotiable constraints

- Repository: `biswasitofficial-svg/Asikon`, branch `main`.
- Production app: Cloudflare Worker + static web app + Supabase.
- Existing app source: `docs/student-app/src/main.js`, `docs/student-app/src/cloud.js`, `docs/student-app/src/core.js`; build output is generated and must not be edited directly.
- Existing migrations are under `supabase/migrations/`.
- Existing authenticated student workspace includes personal `asikon_courses` and `asikon_topics`, tasks, notes, practice, check-ins, AI/tutor conversations and progress records.
- Preserve all existing functionality, user data, authentication, RLS policies, RPCs, routes, build process and Cloudflare deployment behavior.
- Do not rename, repurpose, drop, truncate or overwrite the existing personal `asikon_courses` / `asikon_topics` tables. The new public course catalog must use separate tables and a clear namespace.
- Use additive, versioned Supabase migrations. Never expose service-role keys, AI keys or private storage objects in browser code.
- Inspect the actual repository before coding. Follow its existing vanilla-JS/CSS patterns unless there is a compelling technical reason to change them. Do not introduce a framework or paid dependency without approval.
- Do not claim a feature is deployed or working until it has been implemented, built, tested and the deployment has been verified.

## 2. Product vision

Asikon is NOT merely a video-course marketplace. It is a **Self-Learning + Guided Mentorship + Continuous Assessment + Project-Based Learning Platform** for Computer Science and Technology.

The learner studies independently using curated online resources. Asikon provides a structured roadmap that tells the learner what to study, in what order, and what to do next. Learners report progress and difficulties. A mentor/teacher/AI-assisted learning companion conducts a daily conversation of approximately 15 minutes, asks targeted questions, gathers learner feedback, identifies knowledge gaps, checks improvement and recommends the next learning activity.

The system should gradually assess:
- Current level: beginner, foundational, intermediate, advanced.
- Strength of prerequisites and fundamentals.
- Topic-wise understanding and retention.
- Ability to explain concepts in their own words.
- Problem-solving and independent research ability.
- Project readiness and ability to build without step-by-step copying.
- Learning pace and preferred learning approach, based on observed learning evidence and learner feedback. Treat these as adjustable estimates, never fixed labels or sensitive psychological/medical diagnoses.
- Repeated mistakes, misconceptions, confidence and areas needing revision.

The long-term goal is to guide a learner from their current level to independently researching, designing, building, testing, documenting and presenting real-world projects.

## 3. Course model and languages

- Learning model: **Hybrid, resource-first self-learning**.
- Languages: Bengali and English. Every course, category, module, lesson, resource description, roadmap instruction and assessment should support bilingual content. Store language variants separately or as structured localized fields; do not force one language to be a translation of the other.
- Course materials may include curated video links, classes, articles, documentation, books, PDFs, notes, code repositories, tutorials, exercises, datasets, tools and project references.
- Prefer trusted, high-quality, legal resources. Store resource metadata and links; do not copy or redistribute copyrighted books, paid course videos or PDFs without permission. Clearly label external resources, free/paid resources, language, provider, format and access requirements.
- The platform should be resource-first: a course may consist largely of external references rather than Asikon-hosted video lectures.
- Admins and instructors can create/manage platform courses. Students can create private custom courses from their mobile dashboard using **Add Course**. Student-created courses/resources are private to their owner by default and must never appear in the public catalog unless the owner explicitly submits them and an authorized admin approves publication.

## 4. Course navigation and learner experience

Build two distinct course concepts:

### A. Public / curated platform courses
- Explore / Course Catalog.
- Browse by category, subcategory, skill, level, language, duration and learning goal.
- Clicking a category/course opens its subcategories or course detail as appropriate.
- Course detail contains overview, outcomes, prerequisites, estimated duration, level, bilingual curriculum, ordered modules/topics, resource listings, projects, assessments, certificate criteria, instructor/curator, price and enrollment.
- Under each course, show sub-courses, tracks, modules and topics in a clear hierarchy.
- Each topic/lesson lists relevant resources: video links, classes, text documents, PDF/book references, official documentation, articles, code examples, repositories, exercises and projects.
- Resources can be filtered by type, language, difficulty, free/paid, source and estimated time.
- Provide resource quality/reliability labels and last-reviewed dates.
- Learners can bookmark resources, mark resources as viewed/read, add notes, report broken links and suggest new resources.

### B. Personal custom courses
- Student dashboard has a visible **Add Course** action.
- A student can create a custom course, sub-course/topic, roadmap, lesson and personal resource.
- Students can add external URLs, videos, PDFs/files they have rights to use, books/references, notes, repositories and other study materials.
- Personal courses and resources are private by default, editable and removable by the owner.
- Student custom courses must remain separate from the public curated catalog and must not change public course pricing or catalog visibility.
- Allow a student to optionally submit a personal course/resource for review and possible public inclusion; publication requires admin approval and appropriate rights checks.

## 5. Guided self-learning and 15-minute daily mentorship

Implement a structured learning guidance engine:

1. On enrollment or personal-course creation, capture the learner's current knowledge, goals, available study time, language preference and relevant prerequisites.
2. Provide a baseline diagnostic or placement assessment; do not assume all learners start at beginner level.
3. Generate or let an instructor/admin create a step-by-step roadmap with phases, weekly goals, daily tasks, prerequisite order, resources, practice, review and project milestones.
4. Each learning step includes: what to study, why it matters, estimated time, resource list, expected outcome, practice task and evidence of completion.
5. Learner records daily progress, confidence, questions, time spent, blockers and a short reflection.
6. Schedule a daily 15-minute conversation/check-in. It may be with a human instructor/mentor or an AI tutor. The learner must know which one they are speaking with.
7. Conversation structure should be configurable, with a default pattern:
   - 1–2 min: learner update and confidence
   - 3–5 min: targeted recall and concept questions
   - 3–4 min: diagnose misunderstanding and ask follow-up questions
   - 2–3 min: feedback, reflection and next steps
8. Ask questions based on the exact topics, resources, previous answers and prior misconceptions—not generic unrelated questions.
9. After the conversation, create a reviewable session summary with strengths, gaps, evidence, confidence, recommended revision, next task and suggested questions. Learner/mentor must be able to review and correct it before it becomes part of the learning record.
10. Track progress over time and compare evidence from earlier and later assessments.
11. Adapt pace and roadmap difficulty based on evidence. Do not label learners permanently as slow/fast; let the learner and mentor override recommendations.
12. Project progression should move from guided examples → small exercises → partially guided tasks → independent mini-project → capstone project. Require explanation and demonstration, not merely copied code.
13. Provide mentor dashboards for assigned learners, pending reviews, daily sessions, learner progress, risks and project approvals. Restrict mentors to learners/courses they are assigned to.

## 6. Assessment and project pathway

Support:
- Diagnostic / placement assessments.
- Topic-level recall questions.
- MCQ, multiple-select, true/false, short answer, coding and practical tasks.
- Module quizzes and periodic revision tests.
- Project briefs, milestones, submission links/files, rubrics, feedback and resubmission.
- Oral/explanation-based assessment in daily conversations.
- Skill evidence and competency matrix by topic.
- Configurable pass thresholds and high-achievement thresholds.
- A learner should demonstrate independent project ability before being marked project-ready.
- Keep assessment evidence, grading rubric, attempts and feedback auditable.

## 7. Certificate policy

There is **one certificate type per course**, not separate completion and verification certificates.

- Learners who satisfy the course completion requirements receive the same Course Completion Certificate.
- Completion should be verifiable using a unique certificate ID and public verification page.
- The certificate records the learner, course, issue date, certificate ID, course identity and verification status.
- Strong marks should be reflected as a distinct grade/honours/achievement level on the same certificate or its verification record (for example: Pass, Merit, Distinction), not as a second certificate.
- Configure grade bands per course; sensible initial defaults could be Pass 60–74%, Merit 75–89%, Distinction 90–100%, but allow admin/instructor configuration.
- Do not award a certificate merely because a learner opened every lesson. Course completion must consider required lessons/resources, quizzes, project criteria and final assessment.
- Allow manual review/override only to authorized instructors/admins, with an audit log and reason.
- Certificate verification must not reveal private student profile data.

## 8. Roles and permissions

Support at least these roles:

- **Student:** browse/enroll public courses; create private custom courses, topics, roadmaps and resources; track progress; submit assessments/projects; join daily sessions; view own certificates; submit public-resource suggestions.
- **Instructor:** create courses and learning materials; manage only courses they own or are assigned; create modules, lessons, resources, quizzes, projects and rubrics; review assigned learner submissions; conduct mentorship sessions; recommend roadmaps; assess and approve completion within permission limits.
- **Admin:** full catalog and platform administration; approve/publish courses and resources; manage categories, pricing, offers, instructors, assignments, learner access, certificate policies, reports and moderation.
- **Platform/System:** secure background processing, notifications, certificate IDs, scheduled reminders and webhook handling.

A user may be a student and also have instructor/admin capabilities only when explicitly granted. Never trust a role supplied by the browser. Enforce permissions on the server/database with RLS and secure RPCs. Keep a complete audit trail for privileged actions.

## 9. Full Computer Science & Technology course catalog

Create a scalable category/subcategory/course catalog. The following is the requested initial subject list; include all listed topics. Do not silently omit categories. Avoid duplicate course records where a topic overlaps; use shared tags or related-course links.

### Programming
- Programming Fundamentals
- C Programming
- C++ Programming
- Python Programming
- Java Programming
- JavaScript Programming
- Object-Oriented Programming
- Data Structures & Algorithms
- Competitive Programming
- Problem Solving with Python

### Web Development
- HTML & CSS
- Responsive Web Design
- JavaScript for Web
- React.js
- Next.js
- Node.js & Express
- PHP & Laravel
- Python & Django
- REST API Development
- Full Stack Web Development
- MERN Stack Development

### Mobile Development
- Android Development with Kotlin
- Android Development with Java
- Flutter Development
- React Native Development
- iOS Development with Swift
- Mobile App Backend Development

### AI & Machine Learning
- Introduction to Artificial Intelligence
- Python for AI
- Mathematics for Machine Learning
- Machine Learning Fundamentals
- Deep Learning
- Neural Networks
- Natural Language Processing
- Computer Vision
- Generative AI
- Prompt Engineering
- Large Language Models (LLM)
- AI Agent Development
- Retrieval-Augmented Generation (RAG)
- TensorFlow
- PyTorch

### Data Science & Analytics
- Introduction to Data Science
- Python for Data Science
- Statistics for Data Science
- NumPy & Pandas
- SQL for Data Analysis
- Data Visualization
- Power BI
- Tableau
- Exploratory Data Analysis
- Data Mining
- Predictive Analytics
- Big Data
- Data Engineering

### Cybersecurity
- Cybersecurity Fundamentals
- Linux for Cybersecurity
- Network Security
- Ethical Hacking Fundamentals
- Penetration Testing
- Web Application Security
- Cryptography
- Digital Forensics
- Malware Analysis
- SOC Analyst
- Cloud Security

### Database
- Database Fundamentals
- SQL
- MySQL
- PostgreSQL
- MongoDB
- Database Design
- Database Administration
- Query Optimization
- Supabase & Firebase

### Networking & Cloud
- Networking Fundamentals
- TCP/IP
- CCNA Preparation
- Routing & Switching
- Linux Server Administration
- Windows Server Administration
- AWS Fundamentals
- Azure Fundamentals
- Google Cloud Fundamentals
- AWS Cloud Practitioner Preparation
- Cloudflare
- Serverless Computing

### DevOps & Software Engineering
- Software Engineering Fundamentals
- Git & GitHub
- Linux Command Line & Bash
- Docker
- Kubernetes
- CI/CD
- GitHub Actions
- Terraform
- Software Testing
- Test Automation with Selenium / Playwright
- Software Architecture

### Academic Computer Science
- Discrete Mathematics
- Calculus for Computing
- Linear Algebra & Probability
- Theory of Computation & Automata
- Compiler Design
- Operating Systems
- Computer Architecture
- Digital Logic & Computer Organization
- Computer Graphics
- Distributed Systems
- Parallel Computing

### UI/UX & Game Development
- UI/UX Fundamentals
- Figma
- Design Systems
- Unity Game Development
- Unreal Engine
- 2D Game Development
- 3D Game Development

### Emerging Technology
- Blockchain Fundamentals
- Solidity
- Internet of Things (IoT)
- Embedded Systems
- Arduino
- Robotics
- Quantum Computing

## 10. Proposed initial regular pricing (BDT)

These are proposed planning prices, not mandatory fixed market prices. Store integer minor units (poisha) or a safe integer representation; display BDT correctly. Admin can edit every course price. Launch offer may be 0 BDT (100% launch discount) while the course is free, but do not imply paid checkout works until payment gateway, webhook verification, order state and access control are implemented.

### General price bands
- Short Fundamentals: ৳499–৳999
- Beginner Skill: ৳999–৳1,499
- Intermediate: ৳1,499–৳2,499
- Advanced: ৳2,499–৳3,499
- Project-based: ৳2,999–৳4,999
- Career Track / Bootcamp: ৳5,999–৳12,999

### Specific proposed prices
- C Programming ৳1,299; C++ Programming ৳1,499; Python Programming ৳1,499; JavaScript ৳1,499; Java Programming ৳1,799; OOP ৳1,499; DSA ৳1,999; Competitive Programming ৳2,499; Problem Solving with Python ৳1,499.
- HTML & CSS ৳999; Responsive Design ৳999; JavaScript for Web ৳1,499; React.js ৳2,499; Next.js ৳2,499; Node.js & Express ৳2,499; PHP & Laravel ৳2,499; Django ৳2,999; REST API ৳1,999; Full Stack Web Development ৳4,999; MERN Stack ৳4,999.
- Android Kotlin ৳2,499; Android Java ৳2,499; Flutter ৳2,999; React Native ৳2,999; iOS Swift ৳3,499; Mobile Backend ৳2,499.
- Intro AI ৳1,499; Python for AI ৳1,499; Mathematics for ML ৳1,499; ML Fundamentals ৳2,499; Deep Learning ৳2,999; Neural Networks ৳2,499; NLP ৳2,499; Computer Vision ৳2,999; Generative AI ৳1,999; Prompt Engineering ৳999; LLM ৳2,499; AI Agent Development ৳2,999; RAG ৳2,499; TensorFlow/PyTorch ৳2,499 each.
- Intro Data Science ৳999; Python Data Science ৳1,499; Statistics ৳1,499; NumPy/Pandas ৳1,499; SQL Analysis ৳1,299; Visualization ৳1,499; Power BI ৳1,999; Tableau ৳1,999; EDA ৳1,499; Data Mining ৳1,999; Predictive Analytics ৳2,499; Big Data ৳1,999; Data Engineering ৳2,499.
- Cybersecurity Fundamentals ৳1,499; Linux Security ৳1,499; Network Security ৳1,999; Ethical Hacking ৳2,499; Penetration Testing ৳2,999; Web App Security ৳2,499; Cryptography ৳1,999; Digital Forensics ৳2,499; Malware Analysis ৳2,499; SOC Analyst ৳2,499; Cloud Security ৳2,499.
- Database Fundamentals ৳999; SQL ৳1,299; MySQL/PostgreSQL ৳1,499 each; MongoDB ৳1,999; Database Design ৳1,499; DBA ৳2,499; Query Optimization ৳1,999; Supabase/Firebase ৳1,999.
- Networking Fundamentals ৳1,499; TCP/IP ৳1,499; CCNA Preparation ৳2,999; Routing & Switching ৳1,999; Linux/Windows Server ৳1,999 each; AWS/Azure/GCP Fundamentals ৳1,999 each; AWS Cloud Practitioner Prep ৳2,499; Cloudflare ৳999; Serverless ৳1,999.
- Software Engineering ৳1,499; Git/GitHub ৳999; Linux CLI/Bash ৳999; Docker ৳1,999; Kubernetes ৳2,999; CI/CD ৳1,999; GitHub Actions ৳1,499; Terraform ৳2,499; Software Testing ৳1,499; Selenium/Playwright Automation ৳1,999; Software Architecture ৳2,499.
- Discrete Mathematics ৳999; Calculus ৳999; Linear Algebra/Probability ৳1,299; Theory of Computation/Automata ৳1,499; Compiler Design/OS/Computer Architecture ৳1,999 each; Digital Logic/Computer Organization ৳1,499; Computer Graphics ৳1,999; Distributed Systems ৳2,499; Parallel Computing ৳1,999.
- UI/UX Fundamentals ৳999; Figma ৳1,499; Design Systems ৳1,499.
- Unity ৳2,499; Unreal Engine ৳2,999; 2D Game Development ৳1,999; 3D Game Development ৳2,999.
- Blockchain ৳1,999; Solidity ৳2,999; IoT ৳1,999; Embedded Systems ৳2,499; Arduino ৳1,499; Robotics ৳2,499; Quantum Computing ৳1,999.

## 11. Suggested curriculum pattern

Use a reusable curriculum builder. Each course has ordered modules; each module has ordered topics/lessons; each topic can have one or more learning resources, activities and assessments.

A typical course flow:
1. Orientation, outcomes, prerequisites and diagnostic.
2. Foundations and core concepts.
3. Guided examples and worked practice.
4. Independent practice and retrieval questions.
5. Applied topic tasks.
6. Mini-project.
7. Advanced topics / integration.
8. Capstone project.
9. Final assessment and reflection.
10. Certificate eligibility and next-course recommendations.

Example Python Beginner course modules:
- Introduction: Python overview, installation, IDE, first program.
- Variables & Data Types: variables, strings, numbers, booleans, conversion.
- Conditions & Loops: if/else, for, while, break, continue.
- Functions & Data Structures: functions, lists, tuples, sets, dictionaries.
- OOP & File Handling: classes, objects, inheritance, exceptions, files.
- Final Projects: Student Management System and Expense Tracker.

Do not force the same number of modules/lessons on every course. Allow instructors/admins to customize.

## 12. Database architecture — additive Supabase schema

Design normalized tables with UUID primary keys, timestamps, indexes, constraints, foreign keys, bilingual fields, soft-delete/archive where appropriate, and strict RLS.

Suggested tables (refine names/schema after inspecting current migrations):

### Catalog and content
- `course_categories`
- `course_subcategories`
- `platform_courses`
- `course_localizations`
- `course_skills`
- `course_prerequisites`
- `course_instructors`
- `course_modules`
- `course_topics`
- `course_lessons`
- `learning_resources`
- `resource_localizations`
- `resource_tags`
- `course_projects`
- `project_rubrics`

### Student-owned learning
- `student_custom_courses`
- `student_custom_modules`
- `student_custom_topics`
- `student_resources`
- `student_resource_collections`
- `resource_bookmarks`
- `resource_activity`
- `learning_roadmaps`
- `roadmap_steps`
- `learner_daily_logs`
- `learner_reflections`
- `learner_goals`

### Enrollment and progress
- `course_enrollments`
- `lesson_progress`
- `topic_progress`
- `course_progress_snapshots`
- `course_reviews`

### Assessment and mentorship
- `diagnostic_assessments`
- `assessment_questions`
- `assessment_options`
- `assessment_attempts`
- `assessment_answers`
- `learner_skill_evidence`
- `mentorship_sessions`
- `mentorship_messages`
- `mentorship_summaries`
- `learner_gap_records`
- `learner_recommendations`
- `project_submissions`
- `project_reviews`
- `project_feedback`

### Certificate, pricing and commerce
- `course_completion_rules`
- `course_certificates`
- `certificate_verifications`
- `course_pricing`
- `course_offers`
- `orders`
- `payments`
- `payment_events`

### Administration and moderation
- `platform_roles`
- `course_staff_assignments`
- `course_publication_reviews`
- `resource_moderation_reviews`
- `audit_logs`
- `notifications`

### Required modeling principles
- Public curated catalog is separate from existing personal `asikon_courses` and `asikon_topics`.
- Every student-owned record has an owner/user ID and RLS policy.
- Public courses are visible only when published.
- Instructor access is scoped to assigned courses and learners.
- Student-created custom courses/resources are private by default.
- Public resource submissions require review and publication approval.
- Store external resource URL, title, resource type, provider, language, estimated duration, difficulty, access model, license/rights note, description, tags, author, date checked, status and who added it.
- Store localized title/description/instructions in a normalized localization table or well-defined JSONB structure with validation.
- Track source URL and review date so broken or stale references can be identified.
- Keep answer keys and sensitive grading data inaccessible to students until appropriate reveal.
- Payment webhook processing must be idempotent and server-verified.
- Certificate IDs must be unique and non-guessable; verification endpoint should return only minimal public certificate data.
- Use private Supabase Storage buckets for protected student submissions and paid course files; use short-lived signed URLs after authorization.
- Avoid storing raw sensitive voice recordings by default. Save only learner-approved summaries/transcripts as configured, with clear consent and retention controls.

## 13. Pricing and enrollment rules

- Each public course has regular price, offer price, currency, offer active state, start/end timestamps and price history/audit.
- Initial launch may set offer price to ৳0 and mark launch offer active for all published courses.
- Admin can edit pricing per course or campaign.
- Never fake a crossed-out regular price. The regular price must be the actual intended standard price.
- Free enrollments must create a valid enrollment record without requiring payment.
- Paid enrollment requires order creation, payment gateway integration, server-side verification, idempotent webhooks and only then activation.
- Do not implement a fake payment-success button.
- Price changes must not retroactively alter a student's completed purchase entitlement unless policy explicitly says so.

## 14. UX and accessibility requirements

- Mobile-first, responsive, fast, simple and polished.
- Keep the existing Asikon visual identity and current app experience coherent.
- Provide a clear separation between public catalog courses and personal custom courses.
- Provide visible progress, next step, daily study plan, mentor check-in and pending feedback.
- Support Bengali and English UI/content; do not mix languages unintentionally.
- Accessible labels, keyboard navigation, focus states, readable typography and color contrast.
- Avoid overwhelming the learner: show one clear next action and progressive disclosure.
- Empty states should explain how to add a course/resource or start a roadmap.
- External links should clearly indicate they leave Asikon.
- Show resource type icons and source attribution.
- Do not use fabricated ratings, instructors, completion stats or testimonials.

## 15. Security, privacy and responsible learning analytics

- Enforce RLS on every new user-owned or privileged table.
- Roles and permissions must be validated server-side.
- Use secure RPCs for privileged transitions and certificate issuance.
- Do not trust client-side price, grade, course status, enrollment or role values.
- Record consent for voice/audio sessions and explain what is processed and stored.
- Allow learners to review and correct generated mentorship summaries.
- Collect only data necessary for learning guidance.
- Learning-style and pace indicators are hypotheses from observed evidence, not permanent labels.
- Provide learner controls for data export and deletion consistent with existing Asikon policies.
- Never expose private student notes, custom resources, submissions or mentor conversations to other learners.

## 16. Admin and instructor workflows

Admin:
- Create/edit categories and subcategories.
- Create/approve/publish/archive public courses.
- Assign instructors and reviewers.
- Set course language, levels, prerequisites and outcomes.
- Build curriculum and curate resource libraries.
- Set price/offer and launch free access.
- Configure completion, assessment and grade bands.
- Review learner reports, moderation queues and audit logs.

Instructor:
- Create draft courses and submit for publication.
- Add modules, topics, lessons and bilingual resources.
- Add external videos, documentation, PDFs/books references, repositories and exercises.
- Build quizzes, projects and grading rubrics.
- Review assigned students' progress, daily logs and submissions.
- Conduct 15-minute mentorship sessions and save approved summaries.
- Recommend next steps and approve completion within authorized scope.

Student:
- Browse/enroll in public courses.
- Add a private custom course from the mobile dashboard.
- Add custom modules/topics/resources/references.
- Create personal roadmap and study schedule.
- Mark resources complete and record reflections.
- Report progress and request help.
- Attend daily mentor/AI conversation.
- Take assessments and submit projects.
- View progress, achievements and one course certificate.

## 17. Implementation sequence

Implement incrementally, not as one risky rewrite:

Phase 0 — Repository audit, current data model, route/UI audit, test plan and migration safety review.

Phase 1 — Additive database foundation: catalog, category hierarchy, roles, course localization, modules/topics/resources and RLS.

Phase 2 — Public catalog UI: category navigation, search/filter, course details, subcourses, curriculum and resource listings.

Phase 3 — Student custom course builder: mobile Add Course, personal modules/topics/resources, private visibility and import/link support.

Phase 4 — Roadmap and progress: diagnostic, guided steps, daily logs, reflections, resource completion and adaptive recommendations.

Phase 5 — Mentorship: 15-minute session flow, targeted questions, approved summaries, gap tracking and mentor dashboard.

Phase 6 — Assessments and projects: quizzes, question bank, submissions, rubrics, reviews and independent project milestones.

Phase 7 — Certificates: completion rules, grade bands, single certificate, verification page and audit.

Phase 8 — Pricing and enrollment: launch-free offers, admin pricing, free enrollment; only add real paid checkout when gateway credentials and provider are configured.

Phase 9 — Catalog population: create all requested category/subcategory/course records as Draft or Planned. Do not fabricate lesson videos or resource links. Only publish records with reviewed, real resources and curriculum.

Phase 10 — QA, accessibility, security review, migration tests, two-account isolation tests, mobile testing, build verification and deployment verification.

## 18. Required deliverables

Before coding:
1. Summarize existing architecture and identify exact integration points.
2. Present schema design and RLS matrix.
3. List migration risks and compatibility tests.
4. Identify any missing product decisions; ask only truly blocking questions.

During implementation:
1. Make small, reviewable commits.
2. Add migrations and tests.
3. Keep existing personal study planner working.
4. Add UI progressively and test mobile layouts.
5. Do not seed fake resources, fake instructors, fake learner data or fabricated links.
6. Keep catalog records Draft until verified.

At completion:
1. List changed files and migrations.
2. Explain new tables, roles and access policies.
3. Report test/build results honestly.
4. Provide deployment steps and required environment variables without requesting secrets in chat.
5. Explicitly list features not yet implemented or not verified.

## 19. Acceptance criteria

The work is not complete until:
- Existing users can still sign in and use all existing Asikon features.
- Existing personal courses/topics and student records remain intact.
- Public catalog categories and course hierarchy work on mobile and desktop.
- Clicking a category/course reveals its subcategories/curriculum/resources correctly.
- A student can create a private custom course and add personal resources from their phone.
- Student custom content is not visible to other students.
- Admin/instructor/student permissions are enforced by RLS/server-side checks.
- A learner can follow a step-by-step roadmap and record daily progress.
- Daily mentorship supports a 15-minute guided conversation with topic-aware questions and an editable/approved summary.
- Learner progress, knowledge gaps and improvement are evidence-based and reviewable.
- Quizzes and projects can be assessed with configurable rubrics.
- One certificate is issued after completion; grade/honours reflects strong marks on the same certificate.
- Bilingual course content is supported.
- Free launch enrollment works without a payment gateway.
- No fake paid checkout, fake resources, fake videos or fabricated course claims exist.
- Migrations, RLS tests, build and mobile QA pass.
- No secret keys are exposed and no existing production data is lost.

**Start by auditing the repository and current Supabase schema. Then implement Phase 0 and Phase 1 as a small, additive, tested change. Do not rewrite the entire app in one pass.**
