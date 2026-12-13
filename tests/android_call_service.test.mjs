import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const root = new URL("../", import.meta.url);
const read = path => readFile(new URL(path, root), "utf8");

test("Android study-call manifest enables full-screen microphone service", async () => {
  const manifest = await read("android/AndroidManifest.xml");
  assert.match(manifest, /android.permission.FOREGROUND_SERVICE_MICROPHONE/);
  assert.match(manifest, /android.permission.USE_FULL_SCREEN_INTENT/);
  assert.match(manifest, /android.permission.WAKE_LOCK/);
  assert.match(manifest, /android.permission.VIBRATE/);
  assert.match(manifest, /android:name="\.IncomingCallActivity"/);
  assert.match(manifest, /android:name="\.StudyCallService"/);
  assert.match(manifest, /foregroundServiceType="microphone"/);
});

test("daily call alarm retries twice and records missed or declined events", async () => {
  const alarm = await read("android/src/com/asikon/student/DailyAlarm.java");
  assert.match(alarm, /RETRY_DELAY_MS = 5 \* 60 \* 1000L/);
  assert.match(alarm, /attempt < 2/);
  assert.match(alarm, /scheduleExpiry/);
  assert.match(alarm, /recordEvent\(context, "missed"/);
  assert.match(alarm, /recordEvent\(context, "declined"/);
  assert.match(alarm, /setFullScreenIntent\(fullScreen, true\)/);
});

test("native call service keeps the active call alive for at most fifteen minutes", async () => {
  const service = await read("android/src/com/asikon/student/StudyCallService.java");
  const activity = await read("android/src/com/asikon/student/MainActivity.java");
  assert.match(service, /FOREGROUND_SERVICE_TYPE_MICROPHONE/);
  assert.match(service, /PARTIAL_WAKE_LOCK/);
  assert.match(service, /MAX_CALL_MS = 15 \* 60 \* 1000L/);
  assert.match(activity, /startForegroundService\(service\)/);
  assert.match(activity, /pendingEvents\(\)/);
  assert.match(activity, /acknowledgeEvent/);
});

test("call setup page exposes device checks and backgrounding does not end the call", async () => {
  const pilot = await read("docs/src/pilot-call.js");
  const main = await read("docs/src/main.js");
  assert.match(pilot, /pilotSetupDialog/);
  assert.match(pilot, /data-pilot-setup-enable/);
  assert.match(pilot, /data-pilot-setup-test/);
  assert.doesNotMatch(pilot, /document\.hidden && active/);
  assert.match(main, /pilotSetupDialog\(\)/);
  assert.match(main, /syncNativeEvents/);
});
