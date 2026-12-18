import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_GEMINI_MODEL,
  DEFAULT_GROQ_MODEL,
  REQUEST_TIMEOUT_MS,
  WORKERS_AI_MODEL,
  generateTutorReply,
  sanitizeLearningInput,
} from "../docs/student-app/src/server/llm.mjs";

const prompt = "You are Asikon's AI study tutor. Return a concise answer.";
const input = {language: "English", topic: "Fractions", current_text: "I studied fractions."};
const gemini = (text = "Hello from Gemini.") => Response.json({
  candidates: [{content: {parts: [{text}]}}],
});
const groq = (text = "Hello from Groq.") => Response.json({
  choices: [{message: {content: text}}],
});

test("Gemini is first and uses the default Flash model", async (t) => {
  let captured;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    captured = {url: String(url), options, body: JSON.parse(options.body)};
    return gemini();
  });
  const result = await generateTutorReply({
    env: {GEMINI_API_KEY: "gemini-test-key"},
    systemPrompt: prompt,
    input,
  });
  assert.equal(result.provider, "gemini");
  assert.equal(result.model, DEFAULT_GEMINI_MODEL);
  assert.equal(DEFAULT_GEMINI_MODEL, "gemini-3.8-flash");
  assert.equal(result.response, "Hello from Gemini.");
  assert.match(captured.url, /models\/gemini-3\.8-flash:generateContent$/);
  assert.equal(captured.options.headers["x-goog-api-key"], "gemini-test-key");
  assert.equal(REQUEST_TIMEOUT_MS, 12_000);
  assert.equal(captured.options.signal.aborted, false);
});

test("Gemini failure falls back to Groq", async (t) => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    calls.push({url: String(url), options, body: JSON.parse(options.body)});
    if (String(url).includes("generativelanguage.googleapis.com")) {
      return new Response("rate limited", {status: 429});
    }
    return groq();
  });
  const result = await generateTutorReply({
    env: {GEMINI_API_KEY: "gemini-test-key", GROQ_API_KEY: "groq-test-key"},
    systemPrompt: prompt,
    input,
  });
  assert.equal(result.provider, "groq");
  assert.equal(result.model, DEFAULT_GROQ_MODEL);
  assert.equal(DEFAULT_GROQ_MODEL, "openai/gpt-oss-20b");
  assert.equal(calls.length, 2);
  assert.equal(calls[1].options.headers.Authorization, "Bearer groq-test-key");
  assert.equal(calls[1].body.max_completion_tokens, 300);
  assert.equal("max_tokens" in calls[1].body, false);
});

test("a non-retryable Gemini 401 still falls back to Groq", async (t) => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url) => {
    calls.push(String(url));
    return calls.length === 1
      ? new Response("unauthorized", {status: 401})
      : groq("Groq fallback.");
  });
  const result = await generateTutorReply({
    env: {GEMINI_API_KEY: "bad-key", GROQ_API_KEY: "groq-test-key"},
    systemPrompt: prompt,
    input,
  });
  assert.equal(result.provider, "groq");
  assert.equal(result.response, "Groq fallback.");
});

test("missing Gemini credentials starts with Groq", async (t) => {
  let calls = 0;
  t.mock.method(globalThis, "fetch", async (url) => {
    calls += 1;
    assert.equal(String(url), "https://api.groq.com/openai/v1/chat/completions");
    return groq();
  });
  const result = await generateTutorReply({
    env: {GROQ_API_KEY: "groq-test-key"},
    systemPrompt: prompt,
    input,
  });
  assert.equal(result.provider, "groq");
  assert.equal(calls, 1);
});

test("Gemini timeout falls back to Groq", async (t) => {
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () => {
    calls += 1;
    if (calls === 1) throw new DOMException("Timed out", "TimeoutError");
    return groq();
  });
  const result = await generateTutorReply({
    env: {GEMINI_API_KEY: "gemini-test-key", GROQ_API_KEY: "groq-test-key"},
    systemPrompt: prompt,
    input,
  });
  assert.equal(result.provider, "groq");
  assert.equal(calls, 2);
});

test("Groq failure falls back to the existing verified Workers AI model", async (t) => {
  const calls = [];
  const env = {
    GEMINI_API_KEY: "gemini-test-key",
    GROQ_API_KEY: "groq-test-key",
    ASIKON_FREE_AI_VERIFIED: "true",
    AI: {
      run: async (model, options) => {
        calls.push({model, options});
        return {response: "Workers AI fallback."};
      },
    },
  };
  t.mock.method(globalThis, "fetch", async (url) => {
    if (String(url).includes("generativelanguage.googleapis.com")) {
      return new Response("Gemini unavailable", {status: 503});
    }
    return new Response("Groq unavailable", {status: 503});
  });
  const result = await generateTutorReply({env, systemPrompt: prompt, input});
  assert.equal(result.provider, "workers-ai");
  assert.equal(result.model, WORKERS_AI_MODEL);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].model, "@cf/meta/llama-3.1-8b-instruct");
  assert.equal(calls[0].options.max_tokens, 300);
});

test("all three providers failing returns 503", async (t) => {
  const env = {
    GEMINI_API_KEY: "gemini-test-key",
    GROQ_API_KEY: "groq-test-key",
    ASIKON_FREE_AI_VERIFIED: "true",
    AI: {run: async () => {throw new Error("Workers AI unavailable");}},
  };
  t.mock.method(globalThis, "fetch", async () => new Response("unavailable", {status: 503}));
  await assert.rejects(
    generateTutorReply({env, systemPrompt: prompt, input}),
    (error) => {
      assert.equal(error.status, 503);
      assert.equal(error.code, "LLM_UNAVAILABLE");
      assert.equal(error.causes.length, 3);
      return true;
    },
  );
});

test("Workers AI is the final fallback and remains gated by free-account verification", async () => {
  const calls = [];
  const result = await generateTutorReply({
    env: {
      ASIKON_FREE_AI_VERIFIED: "true",
      AI: {run: async (model, options) => {
        calls.push({model, options});
        return {response: "Existing Workers AI reply."};
      }},
    },
    systemPrompt: prompt,
    input,
  });
  assert.equal(result.provider, "workers-ai");
  assert.equal(result.response, "Existing Workers AI reply.");
  assert.equal(calls.length, 1);
});

test("student name, email, UUIDs and labelled IDs are removed from prompt input", () => {
  const identity = {
    id: "11111111-1111-4111-8111-111111111111",
    email: "amina@example.com",
    user_metadata: {profile: {full_name: "Amina Rahman"}},
  };
  const safe = sanitizeLearningInput({
    language: "English",
    topic: "Fractions",
    student_name: "Amina Rahman",
    studentName: "Amina Rahman",
    email: "amina@example.com",
    emailAddress: "amina@example.com",
    user_id: "11111111-1111-4111-8111-111111111111",
    userId: "11111111-1111-4111-8111-111111111111",
    requestId: "33333333-3333-4333-8333-333333333333",
    recentMessages: [{
      role: "user",
      content: "I am Amina Rahman. My email is amina@example.com. Student ID: 7654321. I need help with fractions.",
    }],
    openTasks: [{title: "Practice fractions", reason: "Compare numerator and denominator."}],
  }, identity);
  const serialized = JSON.stringify(safe);
  for (const privateValue of ["Amina", "Rahman", "amina@example.com", "11111111-1111-4111-8111-111111111111", "7654321", "student_name", "user_id"]) {
    assert.equal(serialized.includes(privateValue), false, privateValue);
  }
  assert.match(serialized, /Fractions/);
  assert.match(serialized, /numerator/);
});

test("model overrides are read from the passed Worker env object", async (t) => {
  let requestedUrl;
  t.mock.method(globalThis, "fetch", async (url) => {
    requestedUrl = String(url);
    return gemini();
  });
  const result = await generateTutorReply({
    env: {GEMINI_API_KEY: "gemini-test-key", GEMINI_MODEL: "gemini-custom-flash"},
    systemPrompt: prompt,
    input,
  });
  assert.equal(result.model, "gemini-custom-flash");
  assert.match(requestedUrl, /gemini-custom-flash:generateContent$/);
});

test("Pinned Groq skips Gemini and does not silently switch models on provider error", async t=>{
  const hosts=[];let fail=false;
  t.mock.method(globalThis,"fetch",async url=>{
    hosts.push(new URL(url).hostname);
    if(fail) return new Response("Temporarily unavailable",{status:503});
    return groq();
  });
  const env={GEMINI_API_KEY:"mock-gemini",GROQ_API_KEY:"mock-groq",ASIKON_FREE_AI_VERIFIED:"true",AI:{run:async()=>assert.fail("Do not fall back for a pinned model")}};
  const run=()=>generateTutorReply({env,systemPrompt:prompt,input,preferredProvider:"groq"});
  assert.equal((await run()).provider,"groq");
  fail=true;
  await assert.rejects(run(),error=>error.code==="LLM_UNAVAILABLE");
  assert.deepEqual(hosts,["api.groq.com","api.groq.com"]);
});
