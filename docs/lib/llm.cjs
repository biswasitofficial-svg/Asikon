const DEFAULT_GEMINI_MODEL = "gemini-3.8-flash";
const DEFAULT_GROQ_MODEL = "openai/gpt-oss-20b";
const REQUEST_TIMEOUT_MS = 12_000;

function unavailable(message, cause) {
  const error = new Error(message);
  error.status = 503;
  error.code = "LLM_UNAVAILABLE";
  if (cause) error.cause = cause;
  return error;
}

function isRetryable(error) {
  return Boolean(
    error?.retryable ||
      error?.name === "AbortError" ||
      error?.name === "TimeoutError" ||
      error?.code === "ETIMEDOUT" ||
      error instanceof TypeError ||
      error?.status === 429 ||
      (Number.isInteger(error?.status) && error.status >= 500),
  );
}

async function requestGemini(systemPrompt, input) {
  if (!process.env.GEMINI_API_KEY) {
    const error = new Error("Gemini API key is not configured.");
    error.retryable = true;
    throw error;
  }

  const model = process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL;
  let response;
  try {
    response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": process.env.GEMINI_API_KEY,
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: "user", parts: [{ text: JSON.stringify(input) }] }],
          generationConfig: {
            responseMimeType: "application/json",
            temperature: 0.35,
            maxOutputTokens: 900,
          },
        }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      },
    );
  } catch (error) {
    if (isRetryable(error)) error.retryable = true;
    throw error;
  }

  if (!response.ok) {
    const error = new Error(`Gemini returned HTTP ${response.status}.`);
    error.status = response.status;
    error.retryable = response.status === 429 || response.status >= 500;
    throw error;
  }

  let data;
  try {
    data = await response.json();
  } catch (cause) {
    const error = new Error("Gemini returned an invalid response.");
    error.retryable = true;
    error.cause = cause;
    throw error;
  }

  const raw = (data?.candidates?.[0]?.content?.parts || [])
    .map((part) => (typeof part.text === "string" ? part.text : ""))
    .join("")
    .trim();
  if (!raw) {
    const error = new Error("Gemini returned an empty response.");
    error.retryable = true;
    throw error;
  }

  return { raw, provider: "gemini", model };
}

async function requestGroq(systemPrompt, input) {
  if (!process.env.GROQ_API_KEY) {
    throw unavailable(
      "No free AI provider is available. Configure GEMINI_API_KEY or GROQ_API_KEY.",
    );
  }

  const model = process.env.GROQ_MODEL || DEFAULT_GROQ_MODEL;
  let response;
  try {
    response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: JSON.stringify(input) },
        ],
        response_format: { type: "json_object" },
        temperature: 0.35,
        max_tokens: 900,
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (cause) {
    throw unavailable(
      "The free AI providers are temporarily unavailable. Please try again shortly.",
      cause,
    );
  }

  if (!response.ok) {
    throw unavailable(
      "The free AI providers are temporarily unavailable. Please try again shortly.",
      new Error(`Groq returned HTTP ${response.status}.`),
    );
  }

  let data;
  try {
    data = await response.json();
  } catch (cause) {
    throw unavailable("Groq returned an invalid response.", cause);
  }

  const raw = data?.choices?.[0]?.message?.content;
  if (typeof raw !== "string" || !raw.trim()) {
    throw unavailable("Groq returned an empty response.");
  }
  return { raw: raw.trim(), provider: "groq", model };
}

async function generateTutorReply({ systemPrompt, input }) {
  let geminiError = null;

  if (process.env.GEMINI_API_KEY) {
    try {
      return await requestGemini(systemPrompt, input);
    } catch (error) {
      if (!isRetryable(error)) {
        throw unavailable(
          "Gemini could not process this request. Check GEMINI_API_KEY and GEMINI_MODEL.",
          error,
        );
      }
      geminiError = error;
    }
  }

  if (!process.env.GROQ_API_KEY) {
    if (geminiError) {
      throw unavailable(
        "Gemini is temporarily unavailable and no Groq fallback is configured.",
        geminiError,
      );
    }
    throw unavailable(
      "No free AI provider is configured. Set GEMINI_API_KEY or GROQ_API_KEY.",
    );
  }

  return requestGroq(systemPrompt, input);
}

module.exports = {
  DEFAULT_GEMINI_MODEL,
  DEFAULT_GROQ_MODEL,
  REQUEST_TIMEOUT_MS,
  generateTutorReply,
};
