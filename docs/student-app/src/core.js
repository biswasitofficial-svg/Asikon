export const CHECKIN_QUESTIONS = [
  "What did you plan to study yesterday?",
  "How much did you complete?",
  "Which topic was difficult?",
  "Explain that topic in your own words.",
  "Try the practice question for this topic, or describe an example.",
  "How confident do you feel, from 1 to 5?",
  "What is a realistic task for your next study session?",
];
export const ROUTES = ["home", "learn", "course", "library", "chat", "calls", "dashboard", "more", "profile", "search", "settings"]
export async function withTimeout(operation, message, milliseconds = 15000) {
  let timer;
  try {
    return await Promise.race([
      operation,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(message)), milliseconds);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
export function routeName(hash) {
  const [name, section] = hash.replace(/^#/, "").split("/");
  if (name === "home" && ["overview","planning","progress","teacher"].includes(section)) return "dashboard";
  return (
    { learning: "learn", insight: "dashboard", "ai-chat": "chat", "my-library": "library" }[name] ||
    (ROUTES.includes(name) ? name : "home")
  );
}
export function localDate(timezone, date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  return ["year", "month", "day"]
    .map((type) => parts.find((p) => p.type === type).value)
    .join("-");
}
export function topicEvidence(topic, attempts) {
  const evidence = attempts
    .filter((a) => a.topic_id === topic.id)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  if (!evidence.length) return { label: "Not started", evidence };
  const recent = evidence.slice(0, 3);
  const days = new Set(recent.map((a) => a.created_at.slice(0, 10)));
  let label = "Learning";
  if (!recent[0].correct) label = "Needs practice";
  else if (recent.length >= 2) label = "Improving";
  if (recent.length === 3 && recent.every((a) => a.correct) && days.size >= 2)
    label = "Stable practice";
  return { label, evidence };
}
export function checkinSummary(responses) {
  return responses
    .map(
      (answer, index) =>
        `${CHECKIN_QUESTIONS[index]}\n${answer || "Not answered"}`,
    )
    .join("\n\n");
}
export function escapeText(value) {
  return String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
}
export function reminderDue(profile, lastDay, snoozeUntil, now = new Date()) {
  if (!profile.reminder_enabled || now.getTime() < snoozeUntil) return false;
  const day = localDate(profile.timezone, now);
  const clock = new Intl.DateTimeFormat("en-GB", {
    timeZone: profile.timezone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(now);
  return day !== lastDay && clock >= profile.checkin_time.slice(0, 5);
}
