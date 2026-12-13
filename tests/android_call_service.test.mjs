import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const root = new URL("../", import.meta.url);
const read = path => readFile(new URL(path, root), "utf8");

test("Android manifest declares lock-screen and microphone foreground-call components", async () => {
  const manifest = await read("android/AndroidManifest.xml");
  assert.match(manifest, /android.permission.FOREGROUND_SERVICE_MICROPHONE/);
  assert.match(manifest, /android.permission.USE_FULL_SCREEN_INTENT/);
  assert.match(manifest, /android.permission.WAKE_LOCK/);
  assert.match(manifest, /android.permission.VIBRATE/);
  assert.match(manifest, /android:name="\.IncomingCallActivity"/);
  assert.match(manifest, /android:name="\.StudyCallService"/);
  assert.match(manifest, /foregroundServiceType="microphone"/);
});

test("daily alarm retries unanswered calls and records local missed or declined events", async () => {
  const alarm = await read("android/src/com/asikon/student/DailyAlarm.java");
  assert.match(alarm, /RETRY_DELAY_MS = 5 \* 60 \* 1000L/);
  assert.match(alarm, /attempt < 2/);
  assert.match(alarm, /recordEvent\(context, "missed"/);
  assert.match(alarm, /recordEvent\(context, "declined"/);
  assert.match(alarm, /setFullScreenIntent\(fullScreen, true\)/);
});

test("native foreground call service is capped at fifteen minutes", async () => {
  const service = await read("android/src/com/asikon/student/StudyCallService.java");
  const activity = await read("android/src/com/asikon/student/MainActivity.java");
  assert.match(service, /FOREGROUND_SERVICE_TYPE_MICROPHONE/);
  assert.match(service, /PARTIAL_WAKE_LOCK/);
  assert.match(service, /MAX_CALL_MS = 15 \* 60 \* 1000L/);
  assert.match(activity, /startForegroundService\(service\)/);
  assert.match(activity, /stopStudyCallService\(\)/);
});

test("Answer opens the existing guided web check-in flow without a new voice endpoint", async () => {
  const incoming = await read("android/src/com/asikon/student/IncomingCallActivity.java");
  const activity = await read("android/src/com/asikon/student/MainActivity.java");
  const app = await read("docs/student-app/src/main.js");
  const pilot = await read("docs/student-app/src/pilot-call.js");
  assert.match(incoming, /putExtra\("incoming", true\)/);
  assert.match(activity, /window\.showIncomingCheckIn/);
  assert.match(app, /window\.showIncomingCheckIn=\(\)=>\{voiceModalOpen=true;chatMode="tutor";navigate\("chat"\);\}/);
  assert.match(app, /bindPilot\(dialog/);
  assert.match(pilot, /export function bindPilot/);
  assert.doesNotMatch(activity, /\/api\/voice-turn|\/api\/voice-session/);
});

test("Android build generates and compiles the manifest R.java source", async () => {
  const build = await read("android/build.sh");
  assert.match(build, /aapt2" link -I "\$platform" --manifest AndroidManifest\.xml --java "\$build\/gen"/);
  assert.match(build, /find src "\$build\/gen" -name '\*\.java'/);
  assert.match(build, /javac --release 8 -classpath "\$platform"/);
});

test("Android CI builds and verifies the development APK on pull requests", async () => {
  const workflow = await read(".github/workflows/android-build.yml");
  assert.match(workflow, /pull_request:/);
  assert.match(workflow, /bash android\/build\.sh/);
  assert.match(workflow, /apksigner verify/);
});
