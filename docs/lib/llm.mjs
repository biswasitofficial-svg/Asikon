const DEFAULT_PROVIDERS = ["gemini", "groq", "workers-ai"];

function providerOrder(env, providers, allowOpenAI) {
  const requested = providers || String(env.LLM_PROVIDERS || DEFAULT_PROVIDERS.join(","))
    .split(",").map(value => value.trim().toLowerCase()).filter(Boolean);
  const order = [...new Set(requested.filter(name => ["gemini", "groq", "workers-ai", "openai"].includes(name)))];
  if (allowOpenAI !== false && env.OPENAI_API_KEY && !order.includes("openai")) order.push("openai");
  return order;
}

function timeoutError() {
  const error = new Error("Provider request timed out after 15 seconds.");
  error.name = "TimeoutError";
  return error;
}

async function requestJson(fetchImpl, url, options) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(timeoutError()), 15000);
  try {
    const response = await fetchImpl(url, { ...options, signal: controller.signal });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(body?.error?.message || body?.message || `Provider returned HTTP ${response.status}.`);
      error.status = response.status;
      error.retryable = response.status === 429 || response.status >= 500;
      throw error;
    }
    return body;
  } catch (error) {
    if (error?.name === "AbortError") throw timeoutError();
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

function messagesFor(system, messages) {
  const history = Array.isArray(messages) ? messages.slice(-8) : [];
  return [
    { role: "system", content: String(system || "") },
    ...history.map(item => ({
      role: item?.role === "assistant" ? "assistant" : "user",
      content: String(item?.content || "").slice(0, 5000),
    })).filter(item => item.content.trim()),
  ];
}

function geminiContents(messages) {
  return messages.filter(item => item.role !== "system").map(item => ({
    role: item.role === "assistant" ? "model" : "user",
    parts: [{ text: item.content }],
  }));
}

function openAiMessages(messages) {
  return messages.map(item => ({ role: item.role, content: item.content }));
}

async function runProvider(name, { system, messages, maxTokens, env, fetchImpl }) {
  if (name === "gemini") {
    if (!env.GEMINI_API_KEY || !env.GEMINI_MODEL) throw new Error("Gemini is not configured.");
    const body = await requestJson(fetchImpl,
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(env.GEMINI_MODEL)}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`,
      { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: geminiContents(messages),
        generationConfig: { maxOutputTokens: maxTokens },
      }) });
    const text = (body.candidates?.[0]?.content?.parts || []).map(part => part.text || "").join("").trim();
    if (!text) throw new Error("Gemini returned an empty response.");
    return { text, provider: "gemini", model: env.GEMINI_MODEL };
  }
  if (name === "groq") {
    if (!env.GROQ_API_KEY || !env.GROQ_MODEL) throw new Error("Groq is not configured.");
    const body = await requestJson(fetchImpl, "https://api.groq.com/openai/v1/chat/completions", {
      method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${env.GROQ_API_KEY}` },
      body: JSON.stringify({ model: env.GROQ_MODEL, messages: openAiMessages(messages), max_tokens: maxTokens }),
    });
    const text = body.choices?.[0]?.message?.content?.trim();
    if (!text) throw new Error("Groq returned an empty response.");
    return { text, provider: "groq", model: env.GROQ_MODEL };
  }
  if (name === "workers-ai") {
    if (!env.AI || !env.WORKERS_AI_MODEL) throw new Error("Workers AI is not configured.");
    let timer;
    const result = await Promise.race([
      env.AI.run(env.WORKERS_AI_MODEL, { messages: openAiMessages(messages), max_tokens: maxTokens }),
      new Promise((_, reject) => { timer = setTimeout(() => reject(timeoutError()), 15000); }),
    ]).finally(() => clearTimeout(timer));
    const text = String(result?.response || result?.output_text || result?.result?.response || "").trim();
    if (!text) throw new Error("Workers AI returned an empty response.");
    return { text, provider: "workers-ai", model: env.WORKERS_AI_MODEL };
  }
  if (name === "openai") {
    if (!env.OPENAI_API_KEY || !env.OPENAI_MODEL) throw new Error("OpenAI is not configured.");
    const body = await requestJson(fetchImpl, "https://api.openai.com/v1/responses", {
      method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${env.OPENAI_API_KEY}` },
      body: JSON.stringify({
        model: env.OPENAI_MODEL,
        instructions: system,
        input: messages.filter(item => item.role !== "system").map(item => ({ role: item.role, content: item.content })),
        max_output_tokens: maxTokens,
      }),
    });
    const text = body.output_text || (body.output || []).flatMap(item => item.content || [])
      .filter(item => item.type === "output_text").map(item => item.text).join("\n");
    if (!text?.trim()) throw new Error("OpenAI returned an empty response.");
    return { text: text.trim(), provider: "openai", model: env.OPENAI_MODEL };
  }
  throw new Error("Unknown LLM provider.");
}

export function hasProvider(env = {}, providers) {
  return providerOrder(env, providers, true).some(name => {
    if (name === "gemini") return Boolean(env.GEMINI_API_KEY && env.GEMINI_MODEL);
    if (name === "groq") return Boolean(env.GROQ_API_KEY && env.GROQ_MODEL);
    if (name === "workers-ai") return Boolean(env.AI && env.WORKERS_AI_MODEL);
    if (name === "openai") return Boolean(env.OPENAI_API_KEY && env.OPENAI_MODEL);
    return false;
  });
}

export async function complete({ system, messages, maxTokens = 400 }, runtime = {}) {
  const env = runtime.env || (typeof process !== "undefined" ? process.env : {});
  const fetchImpl = runtime.fetchImpl || globalThis.fetch;
  const limit = Math.min(400, Math.max(1, Number(maxTokens) || 400));
  const history = messagesFor(system, messages);
  const order = providerOrder(env, runtime.providers, runtime.allowOpenAI);
  let lastError;
  for (const name of order) {
    const configured =
      (name === "gemini" && env.GEMINI_API_KEY && env.GEMINI_MODEL) ||
      (name === "groq" && env.GROQ_API_KEY && env.GROQ_MODEL) ||
      (name === "workers-ai" && env.AI && env.WORKERS_AI_MODEL) ||
      (name === "openai" && env.OPENAI_API_KEY && env.OPENAI_MODEL);
    if (!configured) continue;
    try {
      return await runProvider(name, { system, messages: history, maxTokens: limit, env, fetchImpl });
    } catch (error) {
      lastError = error;
      const retryable = error?.retryable || error?.name === "TimeoutError" || error?.name === "AbortError" || error instanceof TypeError;
      if (!retryable) break;
    }
  }
  return {
    text: "Your tutor is taking a short break. Please try again in a moment.\n\nআপনার টিউটর এখন সাময়িকভাবে ব্যস্ত। একটু পরে আবার চেষ্টা করুন।",
    provider: "fallback",
    model: "unavailable",
    unavailable: true,
    reason: lastError?.status === 429 ? "rate_limited" : lastError?.name === "TimeoutError" ? "timeout" : "providers_unavailable",
  };
}
