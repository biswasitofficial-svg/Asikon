import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "../docs/node_modules/jsdom/lib/api.js";
import { build } from "../docs/node_modules/esbuild/lib/main.js";

const bundle = await build({
  entryPoints: [new URL("../docs/student-app/src/main.js", import.meta.url).pathname],
  bundle: true,
  format: "iife",
  write: false,
  plugins: [{
    name: "course-catalog-cloud-fixture",
    setup(build) {
      build.onResolve({ filter: /\.\/cloud\.js$/ }, () => ({ path: "fixture", namespace: "fixture" }));
      build.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({
        contents: "const fixture=globalThis.testCloud; " +
          "export const client=fixture.client; export const connect=fixture.connect; " +
          "export const checked=fixture.checked; export const snapshot=fixture.snapshot; " +
          "export const rpc=fixture.rpc; export const server=fixture.server; " +
          "export const insert=fixture.insert; export const allRows=fixture.allRows; " +
          "export const legacyNotes=()=>[];",
      }));
    },
  }],
});

const now = new Date().toISOString();
const catalogState = {
  profile: {
    id: "student-a", name: "Student", timezone: "Asia/Dhaka",
    daily_minutes: 15, checkin_time: "19:00", reminder_enabled: false,
    consent_at: now, avatar_path: null,
  },
  courses: [{ id: "personal-course", title: "My Web Learning", priority: 1 }],
  topics: [{ id: "personal-topic", course_id: "personal-course", title: "HTML Basics", practice_key: null }],
  tasks: [], attempts: [], checkins: [], notes: [], activity_events: [],
  focus_sessions: [], conversation_sessions: [], practice_questions: [],
  call_preferences: [], resources: [], saved_resources: [], course_enrollments: [], course_learning_states: [],
  _catalogAvailable: true,
  course_categories: [{ id: "cat-programming", slug: "programming", sort_order: 10, is_active: true }],
  course_category_localizations: [
    { category_id: "cat-programming", locale: "en", title: "Programming", description: "Build programming skills." },
    { category_id: "cat-programming", locale: "bn", title: "প্রোগ্রামিং", description: "প্রোগ্রামিং শিখুন।" },
  ],
  course_subcategories: [], course_subcategory_localizations: [],
  platform_courses: [{
    id: "python-course", slug: "python-foundations", category_id: "cat-programming",
    status: "published", visibility: "public", level: "beginner", language_mode: "both",
    estimated_minutes: 600, regular_price_paisa: 0, offer_price_paisa: null,
    offer_active: false, cover_image_url: "https://cdn.example.test/python-cover.jpg", rating_average: 4.8, rating_count: 18,
  }],
  course_catalog_stats: [{ course_id: "python-course", unique_clickers: 14, learner_count: 8 }],
  course_localizations: [
    {
      course_id: "python-course", locale: "en", title: "Python Foundations",
      summary: "Start learning Python step by step.",
      description: "A practical introduction to Python.",
      learning_outcomes: ["Write simple Python programs"], prerequisites: [],
    },
    {
      course_id: "python-course", locale: "bn", title: "পাইথন ফাউন্ডেশন",
      summary: "ধাপে ধাপে পাইথন শিখুন।",
      description: "পাইথনের ব্যবহারিক পরিচিতি।",
      learning_outcomes: ["সহজ Python প্রোগ্রাম লিখতে পারবেন"], prerequisites: [],
    },
  ],
  course_modules: [{ id: "module-intro", course_id: "python-course", slug: "introduction", sort_order: 1 }],
  course_module_localizations: [
    { module_id: "module-intro", locale: "en", title: "Introduction", description: "Get started." },
    { module_id: "module-intro", locale: "bn", title: "পরিচিতি", description: "শুরু করুন।" },
  ],
  course_topics: [{ id: "topic-python", course_id: "python-course", module_id: "module-intro", slug: "python-overview", sort_order: 1, is_required: true }],
  course_topic_localizations: [
    { topic_id: "topic-python", locale: "en", title: "Python Overview", description: "Understand Python." },
    { topic_id: "topic-python", locale: "bn", title: "পাইথন পরিচিতি", description: "পাইথন সম্পর্কে জানুন।" },
  ],
  course_lessons: [{ id: "lesson-first", course_id: "python-course", topic_id: "topic-python", slug: "first-program", lesson_type: "reading", sort_order: 1, estimated_minutes: 20 }],
  course_lesson_localizations: [
    { lesson_id: "lesson-first", locale: "en", title: "Your first program", instructions: "Read and try the example." },
    { lesson_id: "lesson-first", locale: "bn", title: "আপনার প্রথম প্রোগ্রাম", instructions: "পড়ুন এবং উদাহরণটি চেষ্টা করুন।" },
  ],
  learning_resources: [{
    id: "resource-python", course_id: "python-course", topic_id: "topic-python",
    lesson_id: "lesson-first", resource_type: "documentation", provider: "Python",
    source_url: "https://docs.python.org/3/", status: "published",
  }],
  learning_resource_localizations: [
    { resource_id: "resource-python", locale: "en", title: "Python Documentation", description: "Official Python docs." },
    { resource_id: "resource-python", locale: "bn", title: "পাইথন ডকুমেন্টেশন", description: "অফিশিয়াল ডকুমেন্টেশন।" },
  ],
};

async function openApp(state, hash = "#learn") {
  const dom = new JSDOM('<div id="app-root"></div><p id="notification" hidden></p>', {
    url: "https://asikon.test/" + hash,
    runScripts: "outside-only",
  });
  const window = dom.window;
  window.scrollTo = () => {};
  window.testCloud = {
    connect: async () => true,
    checked: (result) => { if (result.error) throw result.error; return result.data; },
    snapshot: async (options) => ({ ...structuredClone(state), _route: options?.route || "learn" }),
    rpc: async () => null,
    server: async () => ({}),
    insert: async () => ({}),
    allRows: async () => [],
    client: {
      from: (table) => ({
        upsert: (row) => ({
          select: () => ({
            single: async () => {
              if (table === "asikon_course_enrollments") {
                state.course_enrollments ||= [];
                const existing = state.course_enrollments.find((item) => item.course_id === row.course_id);
                const enrollment = existing
                  ? Object.assign(existing, row)
                  : { id: "enrollment-created", ...row, created_at: now };
                if (!existing) state.course_enrollments.push(enrollment);
                return { data: { ...enrollment }, error: null };
              }
              return { data: row, error: null };
            },
          }),
        }),
      }),
      auth: {
        getSession: async () => ({ data: { session: { user: { id: "student-a", email: "student@example.test" } } } }),
        onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
        signOut: async () => ({ data: {} }),
      },
    },
  };
  window.eval(bundle.outputFiles[0].text);
  await new Promise((resolve) => setTimeout(resolve, 80));
  return { dom, window };
}

test("Learning opens a Home-matched ecommerce marketplace and enrolls free courses into Library", async (t) => {
  const { dom, window } = await openApp(catalogState);
  t.after(() => dom.window.close());
  const pause = () => new Promise((resolve) => setTimeout(resolve, 90));

  assert.ok(window.document.querySelector(".course-catalog-heading"));
  assert.match(window.document.querySelector(".course-catalog-heading").textContent, /Find your next skill/);
  assert.equal(window.document.querySelectorAll(".course-catalog-card").length, 1);
  const courseCard = window.document.querySelector(".course-catalog-card");
  assert.equal(window.document.querySelectorAll(".course-cover img").length, 1);
  assert.match(courseCard.textContent, /4\.8/);
  assert.match(courseCard.textContent, /14/);
  assert.match(courseCard.textContent, /8/);
  assert.match(courseCard.textContent, /viewed/);
  assert.match(courseCard.textContent, /learning/);
  assert.ok(courseCard.querySelector(".course-rating"));
  assert.equal(courseCard.querySelectorAll(".course-rating-star").length, 1);
  assert.equal(courseCard.querySelectorAll("button").length, 1);
  assert.match(courseCard.querySelector("button").textContent, /Go/);
  assert.equal(courseCard.querySelector(".course-card-category"), null);
  assert.equal(courseCard.querySelector(".course-catalog-meta"), null);
  assert.equal(courseCard.querySelector(".course-price-row"), null);
  assert.equal(courseCard.querySelector(".course-card-body > p"), null);
  assert.equal(window.document.querySelector(".course-view-tabs"), null);
  assert.equal(window.document.querySelector('[data-action="catalog-view"]'), null);
  assert.equal(window.document.querySelector('[data-action="learn-tab"][data-value="library"]'), null);

  window.document.querySelector('[data-action="catalog-category"][data-id="cat-programming"]').click();
  await pause();
  assert.match(window.document.body.textContent, /Programming/);
  assert.match(window.document.body.textContent, /Python Foundations/);

  window.document.querySelector('[data-action="catalog-course"]').click();
  await pause();
  assert.match(window.document.body.textContent, /Your first program/);
  assert.match(window.document.body.textContent, /Python Documentation/);
  assert.match(window.document.body.textContent, /Enroll for free/);

  window.document.querySelector('[data-action="catalog-locale"][data-value="bn"]').click();
  await pause();
  assert.match(window.document.body.textContent, /পাইথন ফাউন্ডেশন/);
  assert.match(window.document.body.textContent, /আপনার প্রথম প্রোগ্রাম/);

  window.document.querySelector('[data-action="enroll-course"][data-id="python-course"]').click();
  await pause();
  assert.equal(window.location.hash, "#library");
  assert.match(window.document.body.textContent, /Course details/);
  assert.match(window.document.body.textContent, /Python Foundations|পাইথন ফাউন্ডেশন/);
  window.document.querySelector('[data-action="library-back"]').click();
  await pause();
  assert.ok(window.document.querySelector(".library-course-card"));
});

test("Library contains enrolled course details, personal learning paths, private documents and saved resources", async (t) => {
  const state = structuredClone(catalogState);
  state.course_enrollments = [{
    id: "enrollment-a", user_id: "student-a", course_id: "python-course",
    status: "active", progress_percent: 35, created_at: now,
  }];
  state.resources = [{ id: "private-doc", title: "My Study PDF", description: "Private revision notes", file_name: "revision.pdf" }];
  state.saved_resources = [{ resource_key: "python-docs", title: "Python Docs", source_url: "https://docs.python.org/3/" }];
  const { dom, window } = await openApp(state, "#library");
  t.after(() => dom.window.close());
  const pause = () => new Promise((resolve) => setTimeout(resolve, 90));

  assert.match(window.document.body.textContent, /Enrolled courses/);
  assert.match(window.document.body.textContent, /Python Foundations/);
  assert.match(window.document.body.textContent, /My Web Learning/);
  assert.match(window.document.body.textContent, /My Study PDF/);
  assert.match(window.document.body.textContent, /Python Docs/);
  assert.ok(window.document.querySelector(".library-course-card"));

  window.document.querySelector('[data-action="open-library-course"][data-id="python-course"]').click();
  await pause();
  assert.match(window.document.body.textContent, /Your first program/);
  assert.match(window.document.body.textContent, /35%/);
  assert.ok(window.document.querySelector('[data-action="library-back"]'));
});

test("Profile Learning shows enrolled courses and provides a direct route to their Library details", async (t) => {
  const state = structuredClone(catalogState);
  state.course_enrollments = [{
    id: "enrollment-a", user_id: "student-a", course_id: "python-course",
    status: "active", progress_percent: 35, created_at: now,
  }];
  const { dom, window } = await openApp(state, "#profile");
  t.after(() => dom.window.close());
  const pause = () => new Promise((resolve) => setTimeout(resolve, 90));

  window.document.querySelector('[data-action="profile-tab"][data-value="learning"]').click();
  await pause();
  assert.match(window.document.body.textContent, /Enrolled courses/);
  assert.match(window.document.body.textContent, /Python Foundations/);
  assert.ok(window.document.querySelector(".profile-cover-actions [data-route='library']"));
  window.document.querySelector('[data-action="open-library-course"][data-id="python-course"]').click();
  await pause();
  assert.equal(window.location.hash, "#library");
  assert.match(window.document.body.textContent, /Your first program/);
});

test("Learning catalog reports pending setup without bringing back a My Courses tab", async (t) => {
  const state = {
    ...structuredClone(catalogState),
    _catalogAvailable: false,
    course_categories: [], course_category_localizations: [], platform_courses: [],
    course_localizations: [], course_modules: [], course_module_localizations: [],
    course_topics: [], course_topic_localizations: [], course_lessons: [],
    course_lesson_localizations: [], learning_resources: [], learning_resource_localizations: [],
  };
  const { dom, window } = await openApp(state);
  t.after(() => dom.window.close());
  assert.match(window.document.body.textContent, /Course catalog is being connected/);
  assert.equal(window.document.querySelectorAll(".course-category-chip").length, 14);
  assert.equal(window.document.querySelector('[data-action="catalog-view"]'), null);
});

test("planned catalog courses show coming-soon pricing and never offer enrollment", async (t) => {
  const state = structuredClone(catalogState);
  state.platform_courses.push({
    id: "planned-course", slug: "react-js", category_id: "cat-programming",
    status: "planned", visibility: "public", level: "all", language_mode: "both",
    sort_order: 20, estimated_minutes: 0, regular_price_paisa: 0,
    offer_price_paisa: null, offer_active: false, rating_average: 0, rating_count: 0,
  });
  state.course_localizations.push(
    { course_id: "planned-course", locale: "en", title: "React.js", summary: "Planned course. The curriculum and resources will be added after review.", description: "", learning_outcomes: [], prerequisites: [] },
    { course_id: "planned-course", locale: "bn", title: "React.js", summary: "পরিকল্পিত কোর্স। পর্যালোচনার পর কারিকুলাম ও রিসোর্স যুক্ত করা হবে।", description: "", learning_outcomes: [], prerequisites: [] },
  );
  const { dom, window } = await openApp(state);
  t.after(() => dom.window.close());
  const pause = () => new Promise((resolve) => setTimeout(resolve, 90));

  assert.equal(window.document.querySelectorAll(".course-catalog-card").length, 2);
  const plannedCard = window.document.querySelector('[data-action="catalog-course"][data-id="planned-course"]').closest(".course-catalog-card");
  assert.match(plannedCard.textContent, /React\.js/);
  assert.equal(plannedCard.querySelector(".course-price-row"), null);
  assert.equal(plannedCard.querySelector(".course-catalog-meta"), null);
  assert.equal(plannedCard.querySelector('[data-action="enroll-course"]'), null);
  assert.equal(plannedCard.querySelectorAll("button").length, 1);
  assert.match(plannedCard.querySelector("button").textContent, /Go/);
  window.document.querySelector('[data-action="catalog-course"][data-id="planned-course"]').click();
  await pause();
  assert.match(window.document.body.textContent, /enrollment is not open yet/);
  assert.match(window.document.body.textContent, /Curriculum is being prepared/);
});


test("legacy course slug deep links open the canonical course and archived courses stay hidden", async (t) => {
  const state = structuredClone(catalogState);
  state.course_slug_redirects = [{
    old_slug: "legacy-python",
    new_slug: "python-foundations",
  }];
  state.platform_courses.push({
    id: "archived-course", slug: "old-python-basics", category_id: "cat-programming",
    status: "archived", visibility: "public", level: "beginner", language_mode: "both",
    estimated_minutes: 300, regular_price_paisa: 0, offer_price_paisa: null,
    offer_active: false, rating_average: 4.9, rating_count: 10,
  });
  const { dom, window } = await openApp(state, "#learn/course/legacy-python");
  t.after(() => dom.window.close());

  assert.equal(window.location.hash, "#learn/course/python-foundations");
  assert.match(window.document.body.textContent, /Your first program/);
  assert.match(window.document.body.textContent, /Python Documentation/);
  assert.doesNotMatch(window.document.body.textContent, /old-python-basics/i);

  window.document.querySelector('[data-action="catalog-back"]').click();
  await new Promise((resolve) => setTimeout(resolve, 90));
  assert.equal(window.location.hash, "#learn");
  assert.equal(window.document.querySelectorAll(".course-catalog-card").length, 1);
  assert.doesNotMatch(window.document.body.textContent, /old-python-basics/i);
});


test("enrolled course learning workspace restores the learner level and daily checklist from account state", async (t) => {
  const state = structuredClone(catalogState);
  state.course_enrollments = [{
    id: "enrollment-loop", user_id: "student-a", course_id: "python-course",
    status: "active", progress_percent: 10, created_at: now,
  }];
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Dhaka" });
  state.course_learning_states = [{
    id: "learning-state-a", user_id: "student-a", course_id: "python-course",
    learner_level: "intermediate",
    assessment_score: null,
    roadmap: [{ topic_id: "topic-python", day: 1 }],
    daily_checklist: { date: today, items: ["topic-python"], checked: { "topic-python": true } },
    checkin_history: [],
    next_day_plan: [],
  }];
  const { dom, window } = await openApp(state, "#library");
  t.after(() => dom.window.close());
  window.document.querySelector('[data-action="open-library-course"][data-id="python-course"]').click();
  await new Promise((resolve) => setTimeout(resolve, 90));
  assert.ok(window.document.querySelector(".learning-loop-panel"));
  assert.equal(window.document.querySelector("[data-loop-level]").value, "intermediate");
  assert.equal(window.document.querySelector('[data-loop-task="topic-python"]').checked, true);
  assert.match(window.document.querySelector(".learning-loop-panel").textContent, /saved to your account/i);
  assert.match(window.document.querySelector(".learning-loop-panel").textContent, /Text check-in in Chat/);
});
