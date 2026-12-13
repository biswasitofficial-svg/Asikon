import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const {
  DEFAULT_GEMINI_MODEL,
  DEFAULT_GROQ_MODEL,
  REQUEST_TIMEOUT_MS,
  generateTutorReply,
} = require("../docs/lib/llm.cjs");

const prompt = "You are Asikon's AI study tutor. Return JSON.";
const input = { language: "en", current_text: "I studied fractions." };
const json = (say) => JSON.stringify({ say, assessments: [], wrap_up: false });

function withEnv(t, values = {}) {
  const keys = ["GEMINI_API_KEY", "GEMINI_MODEL", "GROQ_API_KEY", "GROQ_MODEL"];
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  for (const key of keys) {
    if (Object.hasOwn(values, key)) process.env[key] = values[key];
    else delete process.env[key];
  }
  t.after(() => {
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  });
}

function gemini(raw = json("Hello from Gemini.")) {
  return Response.json({ candidates: [{ content: { parts: [{ text: raw }] } }] });
}

function groq(raw = json("Hello from Groq.")) {
  return Response.json({ choices: [{ message: { content: raw } }] });
}

test("Gemini succeeds using the current default Flash model and JSON mode", async (t) => {
  withEnv(t, { GEMINI_API_KEY: "gemini-test-key" });
  let captured;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    captured = { url: String(url), options, body: JSON.parse(options.body) };
    return gemini();
  });

  const result = await generateTutorReply({ systemPrompt: prompt, input });
  assert.equal(result.provider, "gemini");
  assert.equal(result.model, DEFAULT_GEMINI_MODEL);
  assert.equal(DEFAULT_GEMINI_MODEL, "gemini-3.8-flash");
  assert.equal(result.raw, json("Hello from Gemini."));
  assert.match(captured.url, /models\/gemini-3\.8-flash:generateContent$/);
  assert.equal(captured.options.headers["x-goog-api-key"], "gemini-test-key");
  assert.equal(captured.body.generationConfig.responseMimeType, "application/json");
  assert.equal(REQUEST_TIMEOUT_MS, 12_000);
  assert.equal(captured.options.signal.aborted, false);
});

test("Gemini 429 falls back to Groq with the current default model", async (t) => {
  withEnv(t, {
    GEMINI_API_KEY: "gemini-test-key",
    GROQ_API_KEY: "groq-test-key",
  });
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    calls.push({ url: String(url), options, body: JSON.parse(options.body) });
    if (String(url).includes("generativelanguage.googleapis.com")) {
      return new Response("rate limited", { status: 429 });
    }
    return groq();
  });

  const result = await generateTutorReply({ systemPrompt: prompt, input });
  assert.equal(result.provider, "groq");
  assert.equal(result.model, DEFAULT_GROQ_MODEL);
  assertEqual(DEFAULT_GROQ_MODEL, "openai/gpt-oss-20b");
  assert.deepEqual(calls[1].body.response_format, { type: "json_object" });
  assert.equal(calls[1].options.headers.Authorization, "Bearer groq-test-key");
});

test("missing Gemini key goes directly to Groq", async (t) => {
  withEnv(t, { GROQ_API_KEY: "groq-test-key" });
  let calls = 0;
  t.mock.method(globalThis, "fetch", async (url) => {
    calls += 1;
    assert.equal(String(url), "https://api.groq.com/openai/v1/chat/completions");
    return groq();
  });

  const result = await generateTutorReply({ systemPrompt: prompt, input });
  assert.equal(result.provider, "groq");
  assert.equal(calls, 1);
});

test("Gemini timeout falls back to Groq", async (t) => {
  withEnv(t, {
    GEMINI_API_KEY: "gemini-test-key",
    GROQ_API_KEY: "groq-test-key",
  });
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url) => {
    calls.push(String(url));
    if (calls.length === 1) throw new DOMException("Timed out", "TimeoutError");
    return groq();
  });

  const result = await generateTutorReply({ systemPrompt: prompt, input });
  assert.equal(result.provider, "groq");
  assert.equal(calls.length, 2);
});

test("both providers failing returns a clear 503 without fabricating a reply", async (t) => {
  withEnv(t, {
    GEMINI_API_KEY: "gemini-test-key",
    GROQ_API_KEY: "groq-test-key",
  });
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () => {
    calls += 1;
    return new Response("provider unavailable", { status: 503 });
  });

  await assert.rejects(
    generateTutorReply({ systemPrompt: prompt, input }),
    (error) => {
      assert.equal(error.status, 503);
      assert.equal(error.code, "LLM_UNAVAILABLE");
      assert.match(error.message, /temporarily unavailable/i);
      assert.equal(calls, 2);
      return true;
    },
  );
});

test("a non-retryable Gemini 4xx does not silently switch providers", async (t) => {
  withEnv(t, {
    GEMINI_API_KEY: "invalid-gemini-key",
    GROQ_API_KEY: "groq-test-key",
  });
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () => {
    calls += 1;
    return new Response("unauthorized", { status: 401 });
  });

  await assert.rejects(
    generateTutorReply({ systemPrompt: prompt, input }),
    (error) => error.status === 503 && calls === 1,
  );
});

test("model environment overrides are respected", async (t) => {
  withEnv(t, {
    GEMINI_API_KEY: "gemini-test-key",
    GEMINI_MODEL: "gemini-custom-flash",
  });
  let requestedUrl;
  t.mock.method(globalThis, "fetch", async (url) => {
    requestedUrl = String(url);
    return gemini();
  });
  const result = await generateTutorReply({ systemPrompt: prompt, input });
  assert.equal(result.model, "gemini-custom-flash");
  assert.match(requestedUrl, /gemini-custom-flash:generateContent$/);
});
