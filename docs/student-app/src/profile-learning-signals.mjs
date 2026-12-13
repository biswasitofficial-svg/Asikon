const dayMs = 86400000;

// Pair the latest scored answer for the same question in each seven-day window.
export function knowledgeGrowth(attempts, now = Date.now()) {
  const recent = new Map();
  const prior = new Map();
  for (const attempt of attempts) {
    const time = Date.parse(attempt.created_at);
    const age = now - time;
    if (typeof attempt.correct !== "boolean" || !attempt.topic_id || !attempt.question_id ||
        !Number.isFinite(age) || age < 0 || age >= 14 * dayMs) continue;
    const window = age < 7 * dayMs ? recent : prior;
    const key = attempt.topic_id + ":" + attempt.question_id;
    if (!window.has(key) || window.get(key).time < time) window.set(key, { time, correct: attempt.correct });
  }
  const matched = [...recent].filter(([key]) => prior.has(key));
  if (matched.length < 3) return null;
  const current = matched.reduce((sum, [, answer]) => sum + Number(answer.correct), 0);
  const previous = matched.reduce((sum, [key]) => sum + Number(prior.get(key).correct), 0);
  return {
    accuracy: Math.round(100 * current / matched.length),
    change: Math.round(100 * (current - previous) / matched.length),
    count: matched.length,
  };
}

export function supportCheckin(values, now = Date.now()) {
  const inputs = ["expected", "missed", "difficulty", "confidence"];
  const result = {};
  for (const key of inputs) {
    const value = Number(values[key]);
    const min = ["difficulty","confidence"].includes(key) ? 1 : 0;
    const max = min === 1 ? 5 : 7;
    if (String(values[key] ?? "").trim() === "" || !Number.isInteger(value) || value < min || value > max) {
      throw new Error("Enter study days from 0–7 and ratings from 1–5.");
    }
    result[key] = value;
  }
  if (result.missed > result.expected) throw new Error("Missed days cannot exceed planned study days.");
  return { ...result, saved_at: new Date(now).toISOString() };
}

// A transparent support indicator. It is separate from the offline OULAD experiment.
export function earlyRiskSignal(checkin, now = Date.now()) {
  if (!checkin) return null;
  const age = now - Date.parse(checkin.saved_at);
  if (!Number.isFinite(age) || age < 0 || age >= 7 * dayMs) return null;
  let values;
  try { values = supportCheckin(checkin, now); } catch { return null; }
  const missed = values.expected ? values.missed / values.expected : 0;
  const difficulty = (values.difficulty - 1) / 4;
  const confidence = (5 - values.confidence) / 4;
  return Math.round(100 * (0.4 * missed + 0.35 * difficulty + 0.25 * confidence));
}
