const DEFAULT_GEMINI_MODEL = "gemini-3.8-flash";
const DEFAULT_GROQ_MODEL = "openai/gpt-oss-20b";
const WORKERS_AI_MODEL = "@cf/meta/llama-3.1-8b-instruct";
const REQUEST_TIMEOUT_MS = 12_000;

const EMAIL_PATTERN = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/giu;
const UUID_PATTERN = /\b[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\b/giu;
const LABELLED_ID_PATTERN = /\b(?:student|user|account|profile|record|session|request|call|topic|task)[\s_-]*(?:id|identifier)\s*[:=#-]?\s*[\p{L}\p{N}_-]{3,}\b/giu;
const GENERIC_ID_PATTERN = /\b(?:id|identifier)\s*[:=#-]\s*[\p{L}\p{N}_-]{3,}\b/giu;
const PRIVATE_KEY_PATTERN = /^(?:id|.*_id|.*Id|email|.*email.*|.*Email.*|name|.*name.*|.*Name.*|user|profile|identity|session|request|call)$/;

function unavailable(causes = []) {
  const error = new Error("The AI tutor is temporarily unavailable. Please retry.");
  error.status = 503;
  error.code = "LLM_UNAVAILABLE";
  if (causes.length) {
    error.causes = causes.map(({provider, error: cause}) => ({
      provider,
      message: cause?.message || "Provider unavailable",
    }));
  }
  return error;
}

function collectIdentityValues(identity) {
  const values = new Set();
  const add = (value) => {
    if (typeof value !== "string") return;
    const trimmed = value.trim();
    if (trimmed.length < 2) return;
    values.add(trimmed);
    if (/\s/u.test(trimmed)) {
      for (const part of trimmed.split(/\s+/u)) {
        if (part.length >= 2) values.add(part);
      }
    }
  };

  add(identity?.id);
  add(identity?.email);
  add(identity?.name);
  const collectNames = (value) => {
    if (!value || typeof value !== "object") return;
    for (const [key, child] of Object.entries(value)) {
      if (/name/i.test(key)) add(child);
      else collectNames(child);
    }
  };
  collectNames(identity?.user_metadata);
  collectNames(identity?.app_metadata);
  return [...values].sort((a, b) => b.length - a.length);
}

function isWordCharacter(character) {
  return Boolean(character && /[\p{L}\p{N}]/u.test(character));
}

function replaceIdentity(text, identityValue) {
  const source = text;
  const lowerSource = source.toLocaleLowerCase();
  const lowerNeedle = identityValue.toLocaleLowerCase();
  let cursor = 0;
  let output = "";
  while (cursor < source.length) {
    const index = lowerSource.indexOf(lowerNeedle, cursor);
    if (index < 0) break;
    const before = index > 0 ? source[index - 1] : "";
    const after = source[index + identityValue.length] || "";
    if (!isWordCharacter(before) && !isWordCharacter(after)) {
      output += source.slice(cursor, index) + "[redacted]";
      cursor = index + identityValue.length;
    } else {
      output += source.slice(cursor, index + 1);
      cursor = index + 1;
    }
  }
  return output + source.slice(cursor);
}

function sanitizeText(value, identityValues) {
  let text = String(value);
  for (const identityValue of identityValues) {
    text = replaceIdentity(text, identityValue);
  }
  return text
    .replace(EMAIL_PATTERN, "[redacted]")
    .replace(UUID_PATTERN, "[redacted]")
    .replace(LABELLED_ID_PATTERN, "[redacted]")
    .replace(GENERIC_ID_PATTERN, "[redacted]");
}

function sanitizeValue(value, identityValues, key = "") {
  if (PRIVATE_KEY_PATTERN.test(key)) return undefined;
  if (typeof value === "string") return sanitizeText(value, identityValues);
  if (Array.isArray(value)) {
    return value
      .map((item) => sanitizeValue(item, identityValues))
      .filter((item) => item !== undefined);
  }
  if (value && typeof value === "object") {
    const result = {};
    for (const [childKey, childValue] of Object.entries(value)) {
      const sanitized = sanitizeValue(childValue, identityValues, childKey);
      if (sanitized !== undefined) result[childKey] = sanitized;
    }
    return result;
  }
  return value;
}

export function sanitizeLearningInput(input, identity = {}) {
  return sanitizeValue(input, collectIdentityValues(identity));
}

async function requestGemini(env, systemPrompt, input, maxTokens) {
  const model = env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL;
  const response = await fetch(
    "https://generativelanguage.googleapis.com/v1beta/models/" +
      encodeURIComponent(model) + ":generateContent",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": env.GEMINI_API_KEY,
      },
      body: JSON.stringify({
        systemInstruction: {parts: [{text: systemPrompt}]},
        contents: [{role: "user", parts: [{text: JSON.stringify(input)}]}],
        generationConfig: {temperature: 0.35, maxOutputTokens: maxTokens},
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    },
  );
  if (!response.ok) throw new Error("Gemini returned HTTP " + response.status + ".");
  const data = await response.json();
  const text = (data?.candidates?.[0]?.content?.parts || [])
    .map((part) => typeof part.text === "string" ? part.text : "")
    .join("")
    .trim();
  if (!text) throw new Error("Gemini returned an empty response.");
  return {response: text, provider: "gemini", model};
}

async function requestGroq(env, systemPrompt, input, maxTokens) {
  const model = env.GROQ_MODEL || DEFAULT_GROQ_MODEL;
  const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + env.GROQ_API_KEY,
    },
    body: JSON.stringify({
      model,
      messages: [
        {role: "system", content: systemPrompt},
        {role: "user", content: JSON.stringify(input)},
      ],
      temperature: 0.35,
      max_completion_tokens: maxTokens,
    }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error("Groq returned HTTP " + response.status + ".");
  const data = await response.json();
  const text = data?.choices?.[0]?.message?.content;
  if (typeof text !== "string" || !text.trim()) throw new Error("Groq returned an empty response.");
  return {response: text.trim(), provider: "groq", model};
}

async function requestOpenAI(env, systemPrompt, input, maxTokens) {
  const model = env.USER_AI_MODEL || "gpt-4o-mini";
  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method:"POST",
    headers:{"Content-Type":"application/json",Authorization:"Bearer "+env.USER_AI_API_KEY},
    body:JSON.stringify({model,messages:[{role:"system",content:systemPrompt},{role:"user",content:JSON.stringify(input)}],temperature:0.35,max_tokens:maxTokens}),
    signal:AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if(!response.ok) throw new Error("OpenAI returned HTTP "+response.status+".");
  const data=await response.json(), text=data?.choices?.[0]?.message?.content;
  if(typeof text!=="string"||!text.trim()) throw new Error("OpenAI returned an empty response.");
  return {response:text.trim(),provider:"openai",model};
}

async function requestWorkersAI(env, systemPrompt, input, maxTokens) {
  if (env.ASIKON_FREE_AI_VERIFIED !== "true" || !env.AI?.run) {
    throw new Error("The verified Workers AI fallback is not configured.");
  }
  const result = await env.AI.run(WORKERS_AI_MODEL, {
    max_tokens: maxTokens,
    messages: [
      {role: "system", content: systemPrompt},
      {role: "user", content: JSON.stringify(input)},
    ],
  });
  const text = typeof result === "string" ? result : result?.response;
  if (typeof text !== "string" || !text.trim()) throw new Error("Workers AI returned an empty response.");
  return {response: text.trim(), provider: "workers-ai", model: WORKERS_AI_MODEL};
}

export async function generateTutorReply({
  env = {},
  systemPrompt,
  input,
  identity,
  maxTokens = 300,
}) {
  const identityValues = collectIdentityValues(identity);
  const safeInput = sanitizeValue(input, identityValues);
  const safeSystemPrompt = sanitizeText(systemPrompt, identityValues);
  const failures = [];

  if (env.USER_AI_API_KEY) {
    try {
      const userEnv = {...env};
      if (env.USER_AI_PROVIDER === "gemini") {
        userEnv.GEMINI_API_KEY = env.USER_AI_API_KEY;
        userEnv.GEMINI_MODEL = env.USER_AI_MODEL;
        return await requestGemini(userEnv,safeSystemPrompt,safeInput,maxTokens);
      }
      if (env.USER_AI_PROVIDER === "groq") {
        userEnv.GROQ_API_KEY = env.USER_AI_API_KEY;
        userEnv.GROQ_MODEL = env.USER_AI_MODEL;
        return await requestGroq(userEnv,safeSystemPrompt,safeInput,maxTokens);
      }
      if (env.USER_AI_PROVIDER === "openai") return await requestOpenAI(userEnv,safeSystemPrompt,safeInput,maxTokens);
    } catch(error) {
      failures.push({provider:"user-configured",error});
    }
  }

  if (env.GEMINI_API_KEY) {
    try {
      return await requestGemini(env, safeSystemPrompt, safeInput, maxTokens);
    } catch (error) {
      failures.push({provider: "gemini", error});
    }
  }

  if (env.GROQ_API_KEY) {
    try {
      return await requestGroq(env, safeSystemPrompt, safeInput, maxTokens);
    } catch (error) {
      failures.push({provider: "groq", error});
    }
  }

  try {
    return await requestWorkersAI(env, safeSystemPrompt, safeInput, maxTokens);
  } catch (error) {
    failures.push({provider: "workers-ai", error});
  }

  throw unavailable(failures);
}

export {
  DEFAULT_GEMINI_MODEL,
  DEFAULT_GROQ_MODEL,
  REQUEST_TIMEOUT_MS,
  WORKERS_AI_MODEL,
};
