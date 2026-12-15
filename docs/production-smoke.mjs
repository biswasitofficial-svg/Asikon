import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

const DEFAULT_BASE_URL = "https://asikon.asikon.workers.dev";

function pause(milliseconds) {
  return new Promise((resolvePromise) => setTimeout(resolvePromise, milliseconds));
}

export async function verifyDeployment({
  baseUrl = DEFAULT_BASE_URL,
  expectedCommit,
  fetchImpl = fetch,
  attempts = 12,
  delayMs = 5000,
  sleep = pause,
} = {}) {
  assert.ok(expectedCommit, "ASIKON_EXPECTED_COMMIT or GITHUB_SHA is required.");
  assert.ok(Number.isInteger(attempts) && attempts > 0, "attempts must be a positive integer.");

  const base = new URL(baseUrl);
  assert.equal(base.protocol, "https:", "Production smoke checks must use HTTPS.");
  let lastError;

  async function get(path) {
    const url = new URL(path, base);
    url.searchParams.set("_asikon_smoke", expectedCommit.slice(0, 12));
    const response = await fetchImpl(url, {
      method: "GET",
      cache: "no-store",
      headers: {
        Accept: path.endsWith(".json") || path.startsWith("/api/") ? "application/json" : "*/*",
        "Cache-Control": "no-cache",
      },
      signal: AbortSignal.timeout(15000),
    });
    assert.ok(response.ok, `${path} returned HTTP ${response.status}.`);
    return response;
  }

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const releaseResponse = await get("/release.json");
      const release = await releaseResponse.json();
      assert.equal(typeof release.build, "string", "release.json must include a build ID.");
      assert.match(release.build, /^[a-f0-9]{12}$/i, "release.json build ID must be a 12-character SHA-256 prefix.");
      assert.equal(
        release.commit,
        expectedCommit,
        `Production is still serving commit ${String(release.commit || "unknown").slice(0, 12)}; expected ${expectedCommit.slice(0, 12)}.`,
      );

      const homeResponse = await get("/");
      const homeType = homeResponse.headers.get("content-type") || "";
      assert.match(homeType, /text\/html/i, "The app root must return HTML.");
      const html = await homeResponse.text();
      assert.ok(html.includes('id="app-root"'), "The app root element is missing.");
      const script = html.match(/<script\b[^>]*\bsrc=["']([^"']*\/phase1\.js(?:\?[^"']*)?)["'][^>]*>/i);
      assert.ok(script, "The production page does not reference its application bundle.");

      const bundleResponse = await get(script[1]);
      const bundle = await bundleResponse.text();
      assert.ok(bundle.length > 1000, "The production application bundle is unexpectedly small.");

      const configResponse = await get("/api/config");
      const config = await configResponse.json();
      assert.equal(config.configured, true, "The Worker API reports that Supabase is not configured.");
      assert.match(config.supabaseUrl || "", /^https:\/\/[a-z0-9-]+\.supabase\.co$/i, "The public Supabase URL is missing or invalid.");
      assert.ok(typeof config.supabaseKey === "string" && config.supabaseKey.length > 20, "The public Supabase key is missing.");
      const exposedSecretName = Object.keys(config).find((key) => /service.?role|secret|openai|gemini|groq/i.test(key));
      assert.equal(exposedSecretName, undefined, "The public config endpoint must not expose server-side secret fields.");

      return {
        version: String(release.version || "unknown"),
        build: release.build,
        commit: release.commit,
        baseUrl: base.origin,
      };
    } catch (error) {
      lastError = error;
      if (attempt < attempts) await sleep(delayMs);
    }
  }

  throw new Error(`Production smoke check failed after ${attempts} attempt(s): ${lastError?.message || "unknown error"}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const result = await verifyDeployment({
      baseUrl: process.env.ASIKON_BASE_URL || DEFAULT_BASE_URL,
      expectedCommit: process.env.ASIKON_EXPECTED_COMMIT || process.env.GITHUB_SHA,
      attempts: Number(process.env.ASIKON_SMOKE_ATTEMPTS || 12),
      delayMs: Number(process.env.ASIKON_SMOKE_DELAY_MS || 5000),
    });
    console.log(`PASS: Asikon production is serving ${result.commit.slice(0, 12)} (build ${result.build}, ${result.version}) at ${result.baseUrl}.`);
    console.log("PASS: app shell, release identity, JavaScript bundle and public Supabase configuration.");
    console.log("PASS: no server-side secret field is exposed by /api/config.");
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
