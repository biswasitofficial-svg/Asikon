import { normalizeState, STORAGE_KEY } from "../student-core.mjs";

export const FOCUS_SECONDS = 25 * 60;
export const reflectionPrefix = "Study reflection\n";
const key = (uid) => "asikon-study-continuity-v1:" + uid;
export function studyState(storage, uid) {
  try {
    const entry = JSON.parse(storage.getItem(key(uid)) || "{}");
    return { timer: entry.timer || null, history: Array.isArray(entry.history) ? entry.history : [], tasks: Array.isArray(entry.tasks) ? entry.tasks : [], archive: entry.archive || null };
  } catch {
    return { timer: null, history: [], tasks: [], archive: null };
  }
}
export const saveStudyState = (storage, uid, state) =>
  storage.setItem(key(uid), JSON.stringify(state));
export const clearStudyState = (storage, uid) => storage.removeItem(key(uid));

export function remainingSeconds(timer, now = Date.now()) {
  if (!timer) return FOCUS_SECONDS;
  return Math.max(0, Math.ceil((timer.endsAt === null ? timer.remainingMs : timer.endsAt - now) / 1000));
}
export function toggleFocus(state, now = Date.now()) {
  const timer = state.timer;
  if (!timer) return { ...state, timer: { startedAt: now, endsAt: now + FOCUS_SECONDS * 1000, remainingMs: null } };
  if (timer.endsAt === null) return { ...state, timer: { ...timer, endsAt: now + timer.remainingMs, remainingMs: null } };
  const remainingMs = Math.max(0, timer.endsAt - now);
  return remainingMs > 0 ? { ...state, timer: { ...timer, endsAt: null, remainingMs } } : state;
}
export function finishFocus(state, now = Date.now()) {
  if (!state.timer) return state;
  const seconds = FOCUS_SECONDS - remainingSeconds(state.timer, now);
  const history = seconds > 0
    ? [...state.history, { startedAt: state.timer.startedAt, seconds }].slice(-1000)
    : state.history;
  return { ...state, timer: null, history };
}

export function readDemoBackup(value) {
  if (!value || !value.profile || !["tasks", "sessions", "attempts", "reflections", "studyChat", "aiChat"].some((k) => Array.isArray(value[k])))
    throw new Error("Choose a JSON backup exported by the old Asikon app.");
  return normalizeState(value);
}
export function browserDemoBackup(storage) {
  try { return readDemoBackup(JSON.parse(storage.getItem(STORAGE_KEY) || "null")); }
  catch { return null; }
}
export function demoNotes(archive) {
  const items = [
    ...archive.reflections.map((r) => "Previous reflection: " + [r.learned, r.challenge].filter(Boolean).join("\n")),
    ...archive.tasks.map((t) => "Previous task: " + t.title + (t.done ? " (completed)" : "")),
    ...archive.attempts.map((a) => "Previous practice: " + a.topicId + " · " + a.answer + (a.correct ? " (correct)" : "")),
    ...[...archive.studyChat, ...archive.aiChat].map((m) => "Previous conversation: " + m.role + " · " + m.text),
  ];
  return [...new Set(items)].slice(0, 200);
}
