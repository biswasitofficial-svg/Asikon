import { createClient } from "@supabase/supabase-js";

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
const optionalCourseCatalogTables = [
  ["course_quizzes", "created_at"],
  ["course_quiz_questions", "sort_order"],
  ["course_viva_prompts", "created_at"],
];
const optionalCourseLearningRecords = [
  ["course_quiz_sessions", "created_at"],
  ["course_quiz_drafts", "updated_at"],
  ["course_quiz_answers", "submitted_at"],
  ["course_viva_attempts", "created_at"],
  ["course_homework", "created_at"],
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
  course_quizzes: [],
  course_quiz_questions: [],
  course_viva_prompts: [],
  course_quiz_sessions: [],
  course_quiz_drafts: [],
  course_quiz_answers: [],
  course_viva_attempts: [],
  course_homework: [],
  course_topic_mastery: [],
  course_catalog_stats: [],
};
function missingCourseCatalogTable(error) {
  return error?.code === "PGRST205" || error?.code === "42P01"
    || /could not find the table|relation .* does not exist/i.test(error?.message || "");
}
function missingCourseLearningFunction(error) {
  return error?.code === "PGRST202" || error?.code === "42883"
    || /could not find the function|function .* does not exist/i.test(error?.message || "");
}
async function optionalRows(name, order, limit) {
  let query = client.from("asikon_" + name).select("*");
  if (order) query = query.order(order, { ascending: false });
  const result = await query.range(0, Math.max(0, limit - 1));
  if (result.error && missingCourseCatalogTable(result.error)) return [];
  if (result.error) throw result.error;
  return result.data || [];
}
async function loadCourseCatalog(limit = 200) {
  const [results, statsResult, optional] = await Promise.all([
    Promise.all(courseCatalogTables.map(async ([name, order]) => {
      let query = client.from("asikon_" + name).select("*");
      if (order) query = query.order(order, { ascending: name !== "learning_resources" });
      const pageSize = Math.min(Math.max(limit, 100), 1000);
      return [name, await query.range(0, pageSize - 1)];
    })),
    client.from("asikon_course_catalog_stats").select("*"),
    Promise.all(optionalCourseCatalogTables.map(async ([name, order]) => [
      name, await optionalRows(name, order, Math.min(Math.max(limit,100),1000)),
    ])),
  ]);
  const missing = results.find(([, result]) => result.error && missingCourseCatalogTable(result.error));
  if (missing) return emptyCourseCatalog;
  const failed = results.find(([, result]) => result.error);
  if (failed) throw failed[1].error;
  if (statsResult.error) console.warn("Course catalog statistics are temporarily unavailable.", statsResult.error);
  return {
    _catalogAvailable: true,
    ...Object.fromEntries(results.map(([name, result]) => [name, result.data || []])),
    ...Object.fromEntries(optional),
    course_catalog_stats: statsResult.error ? [] : (statsResult.data || []),
  };
}
const routeRecords = {
  learn: ["courses","topics","attempts","notes","practice_questions","call_preferences","resources","saved_resources","course_enrollments"],
  course: ["course_enrollments"],
  library: ["courses","topics","attempts","resources","saved_resources","course_enrollments"],
  chat: ["notes","courses","topics","checkins","attempts","conversation_sessions","practice_questions","call_preferences"],
  dashboard: ["topics","tasks","checkins","notes","activity_events","focus_sessions","attempts","teachers","teacher_links","shared_reports","teacher_reviews","call_preferences"],
  profile: ["courses","topics","tasks","attempts","checkins","activity_events","focus_sessions","practice_questions","call_preferences","course_enrollments"],
  more: [],
  search: ["courses","topics","tasks","attempts","notes","conversation_sessions","resources","saved_resources"],
  settings: ["activity_events","call_preferences"],
};
export async function snapshot({ route = "home", limit = 200 } = {}) {
  const summary = checked(await client.rpc("asikon_home_summary"));
  const base = Object.fromEntries(recordNames.map(name => [name, []]));
  if (!summary.profile) return { ...base, profile: null, _route: route };
  if (route === "home") return { ...base, ...summary, tasks: summary.home_summary.next_tasks, _route: route };
  const selectedNames = routeRecords[route] || recordNames;
  const entries = await Promise.all(selectedNames.map(async name => {
    const query = client.from("asikon_" + name).select("*");
    const rows = checked(await (name === "practice_questions" ? query.range(0,limit-1) : query.order("created_at",{ascending:false}).range(0,limit-1)));
    return [name, rows];
  }));
  const records = { ...base, ...Object.fromEntries(entries) };
  const learningRoute = ["learn","course","library","profile"].includes(route);
  if (learningRoute) {
    const optional = await Promise.all(optionalCourseLearningRecords.map(async ([name,order]) => [
      name, await optionalRows(name,order,Math.min(Math.max(limit,100),1000)),
    ]));
    Object.assign(records,Object.fromEntries(optional));
  }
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
  let courseTopicMastery = [];
  if (learningRoute) {
    const courseIds = [...new Set((records.course_enrollments || [])
      .filter(row => row.status === "active").map(row => row.course_id))];
    const masteryResults = await Promise.all(courseIds.map(async courseId => {
      const result = await client.rpc("asikon_course_topic_mastery", { p_course: courseId });
      if (result.error && missingCourseLearningFunction(result.error)) return [];
      if (result.error) throw result.error;
      return (result.data || []).map(row => ({ ...row, course_id: courseId }));
    }));
    courseTopicMastery = masteryResults.flat();
  }
  return { ...records, ...catalog, course_topic_mastery: courseTopicMastery, profile, home_summary: summary.home_summary, _route: route,
    _hasMore: entries.some(([,rows]) => rows.length === limit) };
}
export async function rpc(name, args = {}) {
  return checked(await client.rpc("asikon_" + name, args));
}
export async function server(path, body, method = "POST") {
  const session = checked(await client.auth.getSession()).session;
  if (!session) throw new Error("Please sign in again.");
  const aiRoutes = new Set(["ai-chat","ai-settings","ai-settings/test","voice-session","voice-turn"]);
  if (!aiRoutes.has(path)) throw new Error("Unsupported backend route.");
  const response = await fetch(client.supabaseUrl + "/functions/v1/asikon-ai?route=" + encodeURIComponent(path), {
    method,
    headers: {
      apikey: client.supabaseKey,
      Authorization: `Bearer ${session.access_token}`,
      "Content-Type": "application/json",
    },
    body: ["GET","HEAD"].includes(method) ? undefined : JSON.stringify(body || {}),
    cache: "no-store",
    signal: AbortSignal.timeout(45000),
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
