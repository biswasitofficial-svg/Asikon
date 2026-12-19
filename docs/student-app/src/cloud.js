import { createClient } from "@supabase/supabase-js";
import { localDate } from "./core.js";

export let client;
async function fetchWithTimeout(input, options = {}) {
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (options.signal?.aborted) controller.abort();
  options.signal?.addEventListener("abort", abort, { once: true });
  const timer = setTimeout(abort, 15000);
  try {
    return await fetch(input, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener("abort", abort);
  }
}
export async function connect() {
  const response = await fetchWithTimeout("/api/config", { cache: "no-store" });
  if (!response.ok)
    throw new Error("Cloud configuration could not be loaded. Please retry.");
  const config = await response.json();
  if (!config.configured) return false;
  client = createClient(config.supabaseUrl, config.supabaseKey, {
    global: { fetch: fetchWithTimeout },
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
  return true;
}
export function checked(result) {
  if (result.error) throw new Error(result.error.message);
  return result.data;
}
export async function allRows(table) {
  const rows = [];
  for (let from = 0; ; from += 500) {
    const page = checked(
      await client
        .from("asikon_" + table)
        .select("*")
        .order("created_at", { ascending: false })
        .order(table === "call_preferences" ? "user_id" : "id")
        .range(from, from + 499),
    );
    rows.push(...page);
    if (page.length < 500) return rows;
  }
}
const recordNames = ["courses","topics","tasks","attempts","checkins","notes","activity_events","focus_sessions","conversation_sessions","practice_questions","teacher_reviews","teachers","teacher_links","shared_reports","voice_sessions","announcements","call_preferences","resources","saved_resources"];
const courseCatalogTables = [
  ["course_categories", "sort_order"],
  ["course_category_localizations", null],
  ["course_subcategories", "sort_order"],
  ["course_subcategory_localizations", null],
  ["platform_courses", "sort_order"],
  ["course_localizations", null],
  ["course_modules", "sort_order"],
  ["course_module_localizations", null],
  ["course_topics", "sort_order"],
  ["course_topic_localizations", null],
  ["course_lessons", "sort_order"],
  ["course_lesson_localizations", null],
  ["learning_resources", "created_at"],
  ["learning_resource_localizations", null],
];
const emptyCourseCatalog = {
  _catalogAvailable: false,
  course_categories: [],
  course_category_localizations: [],
  course_subcategories: [],
  course_subcategory_localizations: [],
  platform_courses: [],
  course_localizations: [],
  course_modules: [],
  course_module_localizations: [],
  course_topics: [],
  course_topic_localizations: [],
  course_lessons: [],
  course_lesson_localizations: [],
  learning_resources: [],
  learning_resource_localizations: [],
  course_catalog_stats: [],
};
function missingCourseCatalogTable(error) {
  return error?.code === "PGRST205" || error?.code === "42P01"
    || /could not find the table|relation .* does not exist/i.test(error?.message || "");
}
async function loadCourseCatalog(limit = 200) {
  const [results, statsResult] = await Promise.all([
    Promise.all(courseCatalogTables.map(async ([name, order]) => {
      let query = client.from("asikon_" + name).select("*");
      if (order) query = query.order(order, { ascending: name !== "learning_resources" });
      const pageSize = Math.min(Math.max(limit, 100), 1000);
      return [name, await query.range(0, pageSize - 1)];
    })),
    client.from("asikon_course_catalog_stats").select("*"),
  ]);
  const missing = results.find(([, result]) => result.error && missingCourseCatalogTable(result.error));
  if (missing) return emptyCourseCatalog;
  const failed = results.find(([, result]) => result.error);
  if (failed) throw failed[1].error;
  // Engagement counters are supplementary; never block the Learning page if
  // this optional aggregate endpoint is temporarily unavailable.
  if (statsResult.error) console.warn("Course catalog statistics are temporarily unavailable.", statsResult.error);
  return {
    _catalogAvailable: true,
    ...Object.fromEntries(results.map(([name, result]) => [name, result.data || []])),
    course_catalog_stats: statsResult.error ? [] : (statsResult.data || []),
  };
}
const routeRecords = {
  learn: ["courses","topics","attempts","notes","practice_questions","call_preferences","resources","saved_resources","course_enrollments"],
  course: ["course_enrollments"],
  library: ["courses","topics","attempts","resources","saved_resources","course_enrollments"],
  chat: ["notes","courses","topics","checkins","attempts","conversation_sessions","practice_questions","call_preferences"],
  dashboard: ["topics","tasks","checkins","notes","activity_events","focus_sessions","attempts","teachers","teacher_links","shared_reports","teacher_reviews","call_preferences"],
  profile: ["resources","saved_resources","courses","topics","tasks","attempts","checkins","activity_events","focus_sessions","practice_questions","call_preferences","course_enrollments"],
  more: [],
  search: ["courses","topics","tasks","attempts","notes","conversation_sessions","resources","saved_resources"],
  settings: ["activity_events","call_preferences"],
};
export async function snapshot({ route = "home", limit = 200 } = {}) {
  // Generate a persisted task before the summary so its counters agree with the task list.
  let dailyReading = null;
  if (route === "home" || route === "dashboard") {
    try { dailyReading = checked(await client.rpc("asikon_pilot_daily_reading")); } catch { /* Older deployments retain the existing Home flow. */ }
  }
  const summary = checked(await client.rpc("asikon_home_summary"));
  const base = Object.fromEntries(recordNames.map(name => [name, []]));
  if (!summary.profile) return { ...base, profile: null, _route: route };
  let homeSections = {};
  const reportLimit = route === "calls" ? Math.min(1000,Math.max(20,Math.floor(limit / 10))) : 1;
  const todayLimit = Math.min(Math.max(limit,20),1000);
  if (["home","dashboard","calls"].includes(route)) {
    const quiet = async request => {
      try { return checked(await request()); } catch { return null; }
    };
    const uid = summary.profile.id;
    const today = localDate(summary.profile.timezone);
    const [reports, todayTasks] = await Promise.all([
      quiet(() => client.from("asikon_notes").select("source_key,content,created_at")
        .eq("user_id",uid).like("source_key","guided-____-__-__%").order(route === "calls" ? "created_at" : "source_key",{ascending:false}).range(0,reportLimit-1)),
      route === "calls" ? null : quiet(() => client.from("asikon_tasks").select("*").eq("user_id",uid).eq("due_date",today)
        .order("created_at",{ascending:true}).range(0,todayLimit-1)),
    ]);
    homeSections = { home_daily_reading: dailyReading, home_call_reports: reports ?? [], home_reports_unavailable: reports === null,
      home_today_tasks: todayTasks ?? (summary.home_summary.next_tasks || []).filter(task => task.due_date === today) };
  }
  if (route === "calls") return { ...base, ...summary, ...homeSections, _route: route,
    _hasMore: homeSections.home_call_reports.length === reportLimit && reportLimit < 1000 };
  if (route === "home") return { ...base, ...summary, ...homeSections,
    tasks: summary.home_summary.next_tasks, _route: route,
    _hasMore: (summary.home_summary.today_total ?? 0) > homeSections.home_today_tasks.length && homeSections.home_today_tasks.length >= todayLimit && todayLimit < 1000 };
  const selectedNames = routeRecords[route] || recordNames;
  const entries = await Promise.all(selectedNames.map(async name => {
    const query = client.from("asikon_" + name).select("*");
    const rows = checked(await (name === "practice_questions" ? query.range(0,limit-1) : query.order("created_at",{ascending:false}).range(0,limit-1)));
    return [name, rows];
  }));
  const records = { ...base, ...Object.fromEntries(entries) };
  let profile = summary.profile;
  if (profile && ["profile", "settings"].includes(route)) {
    const images = await Promise.all(["avatar", "cover"].map(async kind => {
      try {
        const path = profile[kind + "_path"];
        const image = path && checked(await client.storage.from("asikon-private-library").createSignedUrl(path, 3600));
        return [kind + "_url", image?.signedUrl || ""];
      } catch { return [kind + "_url", ""]; }
    }));
    profile = { ...profile, ...Object.fromEntries(images) };
  }
  const catalog = ["learn","course","library","profile"].includes(route) ? await loadCourseCatalog(limit) : {};
  return { ...records, ...catalog, ...homeSections, ...(route === "dashboard" ? {announcements:summary.announcements} : {}), profile, home_summary: summary.home_summary, _route: route,
    _hasMore: entries.some(([,rows]) => rows.length === limit) };
}
export async function rpc(name, args = {}) {
  return checked(await client.rpc("asikon_" + name, args));
}
export async function server(path, body, method = "POST", signal = null) {
  const session = checked(await client.auth.getSession()).session;
  if (!session) throw new Error("Please sign in again.");
  const response = await fetch("/api/" + path, {
    method,
    headers: {
      Authorization: `Bearer ${session.access_token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    cache: "no-store",
    signal: signal || AbortSignal.timeout(45000),
  });
  const result = await response
    .json()
    .catch(() => ({ error: "The service could not be reached." }));
  if (!response.ok)
    throw Object.assign(
      new Error(result.error || "The request could not be saved."),
      { status: response.status, code: result.code },
    );
  return result;
}
export async function insert(table, row) {
  return checked(await client.from("asikon_" + table).insert(row).select().single());
}
export function legacyNotes() {
  const notes = [];
  for (const key of ["asikon-browser-profile", "asikon.student.preview.v1"]) {
    try {
      const record = JSON.parse(localStorage.getItem(key) || "null");
      if (!record) continue;
      for (const item of record.summaries || [])
        if (typeof item.summary === "string") notes.push(item.summary);
      for (const item of record.reflections || [])
        notes.push("Previous demo reflection: " + JSON.stringify(item));
      for (const item of record.tasks || [])
        notes.push("Previous demo task: " + JSON.stringify(item));
      for (const item of record.attemptLog || record.attempts || [])
        notes.push("Previous demo practice record: " + JSON.stringify(item));
      for (const item of record.studyChat || record.aiChat || [])
        notes.push("Previous demo conversation: " + JSON.stringify(item));
    } catch {
      /* Leave unreadable local records intact for manual export. */
    }
  }
  try {
    const conversations = JSON.parse(
      localStorage.getItem("asikon-chat-history") || "{}",
    );
    for (const [topic, items] of Object.entries(conversations))
      for (const item of Array.isArray(items) ? items : []) {
        if (typeof item.text === "string")
          notes.push("Previous demo chat · " + topic + " · " + item.text);
      }
  } catch {
    /* Preserve the original if its format cannot be read. */
  }
  return notes
    .filter((text) => text.trim())
    .slice(0, 200)
    .map((text) => text.slice(0, 4000));
}
