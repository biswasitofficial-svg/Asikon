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
  call_preferences: [], resources: [], saved_resources: [], course_enrollments: [],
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
  window.HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open",""); };
  window.HTMLDialogElement.prototype.close = function () { this.removeAttribute("open"); };
  window.testCloud = {
    connect: async () => true,
    checked: (result) => { if (result.error) throw result.error; return result.data; },
    snapshot: async (options) => ({ ...structuredClone(state), _route: options?.route || "learn" }),
    rpc: async (name,args) => {
      if (name === "change_task" || name === "complete_pilot_reading") {
        const task=state.tasks.find(task=>task.id===args.p_id);
        if (task) task.status=args.p_status || "completed";
      }
      return null;
    },
    server: async () => ({}),
    insert: async (table, row) => {
      if (table === "courses") { state.courses ||= []; state.courses.push({...row,id:"private-explore-course"}); }
      return {};
    },
    allRows: async () => [],
    client: {
      from: (table) => ({
        upsert: async (row) => {
          if (table === "asikon_course_enrollments") {
            state.course_enrollments ||= [];
            const existing = state.course_enrollments.find((item) => item.course_id === row.course_id);
            if (existing) Object.assign(existing, row);
            else state.course_enrollments.push({ ...row, created_at: now });
          }
          return { data: null, error: null };
        },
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
  assert.ok(courseCard.querySelector(".course-rating"));
  assert.equal(courseCard.querySelectorAll(".course-rating-star").length, 1);
  assert.equal(courseCard.querySelectorAll("button").length, 1);
  assert.match(courseCard.querySelector("button").textContent, /View details/);
  assert.equal(courseCard.querySelector(".course-card-category"), null);
  assert.equal(courseCard.querySelector(".course-catalog-meta"), null);
  assert.equal(courseCard.querySelector(".course-price-row"), null);
  assert.ok(courseCard.querySelector(".compact-course-meta"));
  assert.equal(window.document.querySelector(".course-view-tabs"), null);
  assert.equal(window.document.querySelector('[data-action="catalog-view"]'), null);
  assert.equal(window.document.querySelector('[data-action="learn-tab"][data-value="library"]'), null);

  assert.equal(window.document.querySelector(".course-category-chips"),null);
  assert.equal(window.document.querySelectorAll(".learning-page [role=tablist]").length,1);
  window.document.querySelector('[data-action="catalog-show-filters"]').click();
  await pause();
  const filter = window.document.querySelector('#catalog-filter-dialog[open] form');
  assert.ok(filter);
  filter.elements.category.value = "cat-programming";
  filter.dispatchEvent(new window.Event("submit",{bubbles:true,cancelable:true}));
  await pause();
  assert.equal(window.document.querySelector('#catalog-filter-dialog[open]'),null);
  assert.equal(window.document.querySelector('.catalog-filter-count').textContent,'1');
  assert.match(window.document.body.textContent, /Programming/);
  assert.match(window.document.body.textContent, /Python Foundations/);

  window.document.querySelector('[data-action="catalog-course"]').click();
  await pause();
  assert.equal(window.location.hash, "#course/python-course");
  assert.ok(window.document.querySelector(".course-detail-page"));
  assert.match(window.document.body.textContent, /Your first program/);
  assert.match(window.document.body.textContent, /Python Documentation/);
  assert.match(window.document.body.textContent, /Enroll Now/);
  assert.ok(window.document.querySelector(".course-enroll-dock [data-action='enroll-course']"));
  window.document.querySelector('[data-action="catalog-back"]').click();
  await pause();
  assert.equal(window.location.hash, "#learn");
  assert.equal(window.document.querySelector('.catalog-filter-count').textContent, '1');
  window.document.querySelector('[data-action="catalog-course"]').click();
  await pause();
  assert.equal(window.location.hash, "#course/python-course");


  window.document.querySelector('[data-action="catalog-locale"][data-value="bn"]').click();
  await pause();
  assert.match(window.document.body.textContent, /পাইথন ফাউন্ডেশন/);
  assert.match(window.document.body.textContent, /আপনার প্রথম প্রোগ্রাম/);

  window.document.querySelector('[data-action="enroll-course"][data-id="python-course"]').click();
  await pause();
  assert.equal(window.location.hash, "#library");
  assert.match(window.document.body.textContent, /Course details/);
  assert.match(window.document.body.textContent, /Python Foundations|পাইথন ফাউন্ডেশন/);
  assert.match(window.document.body.textContent, /Python Documentation|পাইথন ডকুমেন্টেশন/);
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
  assert.ok(window.document.querySelector(".profile-enrolled-section [data-route='library']"));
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
  assert.ok(window.document.querySelectorAll("#catalog-filter-dialog select[name=category] option").length >= 10);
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
  assert.match(plannedCard.querySelector("button").textContent, /View details/);
  window.document.querySelector('[data-action="catalog-course"][data-id="planned-course"]').click();
  await pause();
  assert.equal(window.location.hash, "#course/planned-course");
  assert.ok(window.document.querySelector(".course-detail-page"));
  assert.match(window.document.body.textContent, /enrollment is not open yet/);
  assert.match(window.document.body.textContent, /Curriculum is being prepared/);
  assert.equal(window.document.querySelector('[data-action="enroll-course"]'), null);
  const comingSoonEnroll = window.document.querySelector(".course-detail-cta.disabled");
  assert.ok(comingSoonEnroll);
  assert.equal(comingSoonEnroll.disabled, true);
  assert.match(comingSoonEnroll.textContent, /Enroll Now.*Coming Soon/);
});


test("Computer Fundamentals pilot is featured above all upcoming catalog courses", async (t) => {
  const state = structuredClone(catalogState);
  const pilot = structuredClone(state.platform_courses[0]);
  pilot.id = "computer-fundamentals-course";
  pilot.slug = "computer-fundamentals";
  state.platform_courses = [state.platform_courses[0], pilot];
  state.course_localizations.push(
    { course_id: pilot.id, locale: "en", title: "Fundamentals of Computer Engineering", summary: "Pilot course." },
    { course_id: pilot.id, locale: "bn", title: "কম্পিউটার ইঞ্জিনিয়ারিংয়ের মৌলিক বিষয়", summary: "পাইলট কোর্স।" },
  );
  const { dom, window } = await openApp(state);
  t.after(() => dom.window.close());
  assert.equal(window.document.querySelectorAll(".compact-course-grid").length,2);
  assert.equal(window.document.querySelectorAll(".catalog-featured .course-catalog-card").length,1);
  const cards=[...window.document.querySelectorAll(".compact-course-grid .course-catalog-card")];
  assert.equal(cards.length,2);
  assert.match(cards[0].textContent,/Fundamentals of Computer Engineering/);
  assert.match(cards[1].textContent,/Python Foundations/);
});


test("Fundamentals of Computer Engineering and existing courses appear once in one list", async (t) => {
  const state = structuredClone(catalogState);
  state.platform_courses.push({
    ...structuredClone(state.platform_courses[0]),
    id: "fce-pilot-course",
    slug: "fundamentals-of-computer-engineering",
  });
  state.platform_courses.push({...state.platform_courses[0],id:"old-pilot-alias",slug:"computer-fundamentals"});
  state.course_localizations.push(
    { course_id: "fce-pilot-course", locale: "en", title: "Fundamentals of Computer Engineering", summary: "First-year computer engineering pilot." },
    { course_id: "fce-pilot-course", locale: "bn", title: "কম্পিউটার ইঞ্জিনিয়ারিংয়ের মৌলিক বিষয়", summary: "প্রথম বর্ষের পাইলট কোর্স।" },
  );
  const { dom, window } = await openApp(state);
  t.after(() => dom.window.close());
  const cards=[...window.document.querySelectorAll(".compact-course-grid .course-catalog-card")];
  assert.equal(cards.length,3);
  assert.equal(window.document.querySelectorAll(".catalog-featured .course-catalog-card").length,1);
  assert.equal(window.document.querySelectorAll(".catalog-upcoming .course-catalog-card").length,2);
  assert.match(cards[0].textContent,/Fundamentals of Computer Engineering/);
  assert.match(cards[1].textContent,/Python Foundations/);
  assert.equal(window.document.querySelector(".catalog-featured h3").textContent,"Featured Courses");
  assert.equal(window.document.querySelector(".catalog-upcoming h3").textContent,"Upcoming Courses");
});

test("Explore searches and deduplicates the catalog; personal additions are not public", async t=>{
  const state=structuredClone(catalogState);
  state.platform_courses.push({...state.platform_courses[0]});
  const {dom,window}=await openApp(state);
  t.after(()=>dom.window.close());
  const pause=()=>new Promise(resolve=>setTimeout(resolve,80));
  assert.equal(window.document.querySelectorAll(".compact-course-grid article").length,1);
  const search=window.document.querySelector("#course-catalog-search");
  search.value="no such title";search.dispatchEvent(new window.Event("input",{bubbles:true}));
  assert.equal(window.document.querySelectorAll(".compact-course-grid article:not([hidden])").length,0);
  assert.equal(window.document.querySelector("[data-catalog-empty]").hidden,false);
  search.value="Python";search.dispatchEvent(new window.Event("input",{bubbles:true}));
  assert.equal(window.document.querySelectorAll(".compact-course-grid article:not([hidden])").length,1);
  const publicCount=state.platform_courses.length;
  window.document.querySelector('[data-action="catalog-show-add"]').click();await pause();
  const form=window.document.querySelector('#catalog-add-dialog[open] form');
  assert.ok(form);
  form.elements.title.value="My revision";
  form.dispatchEvent(new window.Event("submit",{bubbles:true,cancelable:true}));await pause();
  assert.equal(state.platform_courses.length,publicCount);
  assert.ok(state.courses.some(row=>row.user_id==="student-a" && row.title==="My revision"));
  assert.equal(window.document.querySelector("#catalog-add-dialog[open]"),null);
});

test("Computer Fundamentals sample travels from Featured to Library and links today’s resource from Home", async (t) => {
  const state = structuredClone(catalogState);
  state.course_enrollments = [];
  const course = state.platform_courses[0];
  course.slug = "fundamentals-of-computer-engineering";
  state.course_localizations[0].title = "Computer Fundamentals";
  state.course_localizations[1].title = "কম্পিউটার ফান্ডামেন্টালস";
  state.course_module_localizations[0].title = "Unit 01 — Introduction to computers";
  state.course_module_localizations[1].title = "ইউনিট ০১ — কম্পিউটারের পরিচিতি";
  state.course_topic_localizations[0].title = "Input, process and output";
  state.course_topic_localizations[1].title = "ইনপুট, প্রসেস ও আউটপুট";
  state.course_lesson_localizations[0].title = "The input–process–output cycle";
  state.course_lesson_localizations[1].title = "ইনপুট–প্রসেস–আউটপুট চক্র";
  state.learning_resources[0].source_url = "https://www.open.edu/openlearn/digital-computing/an-introduction-computers-and-computer-systems/";
  state.learning_resource_localizations[0].title = "OpenLearn — Introduction to Computers";
  state.learning_resource_localizations[1].title = "OpenLearn — কম্পিউটারের পরিচিতি";
  state.learning_resources.push({id:"general-handout",course_id:course.id,resource_type:"pdf",provider:"Asikon notes",source_url:"https://example.test/handout",status:"published"});
  state.tasks.push(
    {id:"reading-task",title:"Computer Introduction",minutes:10,due_date:new Date().toISOString().slice(0,10),status:"planned",course_reading_position:1},
    {id:"reading-next",title:"Book pages 1–2",minutes:8,due_date:new Date().toISOString().slice(0,10),status:"planned",course_reading_position:2,expected_outcome:"Read pages 1–2"});
  state.home_daily_reading=[{task_id:"reading-task",url:state.learning_resources[0].source_url},
    {task_id:"reading-next",url:"https://example.test/handout.pdf",page_from:1,page_to:2}];
  const {dom,window} = await openApp(state);
  t.after(()=>dom.window.close());
  const until=async(selector)=>{
    for(let attempt=0;attempt<75;attempt++){
      const el=window.document.querySelector(selector);
      if(el) return el;
      await new Promise(resolve=>setTimeout(resolve,20));
    }
    assert.fail("Missing "+selector);
  };
  const featured=await until(".catalog-featured [data-action=catalog-course]");
  assert.ok(featured);
  featured.click();await until(".course-detail-page .course-module");
  (await until('[data-action="catalog-locale"][data-value="bn"]')).click();await until('.course-module');
  assert.match(window.document.querySelector(".course-module").textContent,/ইউনিট ০১/);
  (await until('[data-action="enroll-course"]')).click();await until('.library-page .course-lesson-row');
  assert.equal(window.location.hash,"#library");
  assert.equal(state.course_enrollments.length,1);
  assert.match(window.document.querySelector(".course-lesson-row").textContent,/ইনপুট–প্রসেস–আউটপুট চক্র/);
  assert.equal(window.document.querySelector(".course-lesson-row a").href,state.learning_resources[0].source_url);
  assert.equal(window.document.querySelector(".course-detail-progress strong").textContent,"0%");
  assert.ok(window.document.querySelector("#course-shared-resources"));
  assert.equal(window.document.querySelector('a[href="https://example.test/handout"]').closest("section").querySelector("h3").id,"course-shared-resources");
  window.location.hash="#home";
  const reading=await until(".home-task-resource");
  assert.equal(reading.href,state.learning_resources[0].source_url);
  assert.equal(reading.target,"_blank");
  assert.equal(state.tasks[0].status,"planned","opening a link must not mark the item done");
  assert.equal(window.document.querySelector('[data-id="reading-next"][data-action="complete-pilot-reading"]'),null);
  assert.equal(window.document.querySelector('[data-reading-task="reading-next"] a').href,"https://example.test/handout.pdf#page=1");
  (await until('[data-id="reading-task"][data-action="complete-pilot-reading"]')).click();
  await until('[data-id="reading-next"][data-action="complete-pilot-reading"]');
  assert.equal(state.tasks[0].status,"completed");
  assert.match(window.document.querySelector('[data-reading-task="reading-task"]').textContent,/Completed/);
  assert.equal(window.document.querySelector(".home-reading-plan progress").value,1);
});
