import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "../docs/node_modules/jsdom/lib/api.js";
import { build } from "../docs/node_modules/esbuild/lib/main.js";

const bundle = await build({
  entryPoints: [new URL("../docs/src/main.js", import.meta.url).pathname],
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
  call_preferences: [], resources: [], saved_resources: [],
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
    estimated_minutes: 600, regular_price_paisa: 149900, offer_price_paisa: null,
    offer_active: false,
  }],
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

test("Learning Courses opens a bilingual catalog, category, course curriculum and preserves My Courses", async (t) => {
  const { dom, window } = await openApp(catalogState);
  t.after(() => dom.window.close());
  const pause = () => new Promise((resolve) => setTimeout(resolve, 30));
  assert.ok(window.document.querySelector(".course-catalog-heading"));
  assert.match(window.document.querySelector(".course-catalog-heading").textContent, /Build your own learning path/);
  assert.equal(window.document.querySelectorAll(".course-category-card").length, 1);

  window.document.querySelector('[data-action="catalog-category"]').click();
  await pause();
  assert.match(window.document.body.textContent, /Programming/);
  assert.ok(window.document.querySelector(".course-catalog-card"));
  assert.match(window.document.body.textContent, /Python Foundations/);

  window.document.querySelector('[data-action="catalog-course"]').click();
  await pause();
  assert.match(window.document.body.textContent, /Your first program/);
  assert.match(window.document.body.textContent, /Python Documentation/);

  window.document.querySelector('[data-action="catalog-locale"][data-value="bn"]').click();
  await pause();
  assert.match(window.document.body.textContent, /পাইথন ফাউন্ডেশন/);
  assert.match(window.document.body.textContent, /আপনার প্রথম প্রোগ্রাম/);

  window.document.querySelector('[data-action="catalog-view"][data-value="mine"]').click();
  await pause();
  assert.match(window.document.body.textContent, /My Web Learning/);
  assert.ok(window.document.querySelector('[data-form="course"]'));
  assert.ok(window.document.querySelector('[data-form="topic"]'));
  assert.equal(window.document.querySelectorAll(".course-builder").length, 2);
});

test("Learning Courses clearly reports pending catalog migration and still shows fallback categories", async (t) => {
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
  assert.match(window.document.body.textContent, /Course catalog setup is pending/);
  assert.ok(window.document.querySelectorAll(".course-category-card").length >= 10);
  assert.ok(window.document.querySelector('[data-action="catalog-view"][data-value="mine"]'));
});

test("planned catalog courses appear as Coming soon and do not claim enrollment is open", async (t) => {
  const state = structuredClone(catalogState);
  state.platform_courses.push({
    id: "planned-course", slug: "react-js", category_id: "cat-programming",
    status: "planned", visibility: "public", level: "all", language_mode: "both",
    sort_order: 20, estimated_minutes: 0, regular_price_paisa: 0,
    offer_price_paisa: null, offer_active: false,
  });
  state.course_localizations.push(
    { course_id: "planned-course", locale: "en", title: "React.js", summary: "Planned course. The curriculum and resources will be added after review.", description: "", learning_outcomes: [], prerequisites: [] },
    { course_id: "planned-course", locale: "bn", title: "React.js", summary: "পরিকল্পিত কোর্স। পর্যালোচনার পর কারিকুলাম ও রিসোর্স যুক্ত করা হবে।", description: "", learning_outcomes: [], prerequisites: [] },
  );
  const { dom, window } = await openApp(state);
  t.after(() => dom.window.close());
  const pause = () => new Promise((resolve) => setTimeout(resolve, 30));
  assert.match(window.document.querySelector(".course-category-count").textContent, /2 courses/);
  window.document.querySelector('[data-action="catalog-category"]').click();
  await pause();
  assert.match(window.document.body.textContent, /React\.js/);
  assert.match(window.document.body.textContent, /Coming soon/);
  assert.equal(window.document.querySelectorAll(".course-catalog-card").length, 2);
  const plannedButton = window.document.querySelector('[data-action="catalog-course"][data-id="planned-course"]');
  assert.equal(
    plannedButton.closest(".course-catalog-card").querySelector(".course-catalog-price").getAttribute("aria-label"),
    "Coming soon; enrollment is not open",
  );
  window.document.querySelector('[data-action="catalog-course"][data-id="planned-course"]').click();
  await pause();
  assert.match(window.document.body.textContent, /enrollment is not open yet/);
  assert.match(window.document.body.textContent, /Curriculum is being prepared/);
});
