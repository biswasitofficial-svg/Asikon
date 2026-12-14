# Asikon Android development application

This application opens `https://asikon.asikon.workers.dev/` and uses the same Supabase login and `asikon_` tables as the web app. It does not use the separate `pilot/` backend or SQLite identities. Its current voice call is a free, turn-based Gemini/Groq/Cloudflare AI experience; it does not call a paid realtime audio API.

## Student flow
1. Install the development APK on a controlled test device, sign in, and open Profile.
2. Select check-in time/timezone and enable **Android daily voice invitations**. Save preferences.
3. Allow notifications. Exact-alarm permission improves timing; approximate alarms are used otherwise.
4. On the first voice call, review and accept the free voice/AI disclosure, then allow Android microphone permission. Android remembers microphone permission until you revoke it; Asikon remembers the separate AI-provider consent for that signed-in student until it is revoked.
5. On later calls, tapping the phone icon opens the full-screen call and starts automatically when consent and microphone permission are already available. Speak naturally; Asikon listens one turn at a time, replies using free AI providers and speaks through the device voice. Mute, speaker and End Call controls are available.
6. Keep Asikon visible during the session. Calls end at 15 minutes or when you choose End Call. Review/edit and explicitly approve the study summary before it is saved.

Asikon does not record or upload raw microphone audio. Android SpeechRecognizer (which may use an on-device or system speech service) transcribes the student's speech; only the transcript, topic and prompt are sent to the Cloudflare Worker for Gemini → Groq → verified Cloudflare Workers AI fallback. Android TextToSpeech speaks the reply. Gemini's free tier may use submitted content to improve Google products; this is disclosed before opt-in. Only student-approved summaries persist. An invitation is an Android notification, not a telephone-number call. Android battery limits, force-stop and background restrictions can interrupt a session.

Saving updated preferences reschedules local alarms. Sign-out/pause cancels local invitations. Schedules are device-local and restored after reboot; enable invitations on the one device intended to receive them.

## Build
Requires Java, Android SDK platform 35/build tools 35.0.0 and their accepted licenses:

```bash
export ANDROID_SDK_ROOT=/path/to/android-sdk
bash android/build.sh
```

Output: `android/dist/Asikon.apk` (ignored by Git). `ANDROID_PLATFORM_JAR`, `ANDROID_BUILD_TOOLS` and optional `ECJ_JAR` support an existing toolchain. By default the script uses a private local development signing key. For controlled upgrades set `APK_KEYSTORE` and `APK_KEY_ALIAS` and preserve that key; do not commit it.

The free voice call uses Android `SpeechRecognizer` and `TextToSpeech` with the authenticated Cloudflare-only `/api/voice-turn` endpoint. The Worker uses Gemini first, Groq second and verified Cloudflare Workers AI as fallback; no OpenAI Realtime or other paid voice API is required. Provider keys remain Cloudflare Worker Secrets and must never be added to the APK or repository. `SUPABASE_SERVICE_ROLE_KEY` is required for server-side AI request finalization; `ASIKON_FREE_AI_VERIFIED=true` enables the verified Workers AI fallback. The server-side call-turn quota and 15-minute call limit remain in force. Speech is turn-based, not full-duplex streaming, and requires the app to remain in the foreground.

## Public download URL

The stable public APK link is:

`https://asikon.vercel.app/download/android`

The landing page routes this URL to the latest `docs/about-static/Asikon.apk` committed to the repository. The download response uses `no-store` caching and is bypassed by the service worker, so browsers should not keep serving a previously cached APK.

This URL does **not** compile a new APK automatically. For each Android release, rebuild the app and replace `docs/about-static/Asikon.apk`. To allow an update to install over an existing installation, sign it with the same preserved private keystore and alias. Do not use a newly generated local debug key for a release upgrade. The currently committed APK remains a development artifact, not a production release.

The web app is served from the single canonical landing site at `https://asikon.vercel.app/`; `/student` opens the current deployed web app.

## Validation remaining
The APK has built and passed signature verification. Real microphone/provider connectivity, background/lock-screen behavior, actual notification delivery, 15-minute device timing and next-day memory require physical-phone testing. This artifact is not a production release.
