# Asikon Android development application

This application opens `https://asikon.asikon.workers.dev/` and uses the same Supabase login and `asikon_` tables as the web app. It does not use the separate `pilot/` backend or SQLite identities.

## Student flow
1. Install the development APK on a controlled test device, sign in, and open Profile.
2. Select check-in time/timezone and enable **Android daily voice invitations**. Save preferences.
3. Allow notifications. Exact-alarm permission improves timing; approximate alarms are used otherwise.
4. Answer the daily invitation, review voice-processing information, test the microphone/speaker, and explicitly start the study call. Decline dismisses today's invitation.
5. Keep Asikon visible during the session. Android SpeechRecognizer and TextToSpeech provide device speech; if Bengali speech is unavailable, type the answer. A microphone foreground service and partial wake lock keep the active session available while the screen is locked; the incoming-call activity uses a full-screen notification when Android permits it. End at any time or after 15 minutes. Review/edit and explicitly approve the summary before saving it.

Asikon does not record or upload raw audio. Device/browser speech services may process audio under their own provider terms. During a call, the live text transcript stays in browser memory and is sent to the consented AI provider for replies and summarization; Asikon does not save the full voice-call transcript. Only checked-answer evidence and the student-approved summary/next-day task sync to the shared Asikon account. An invitation is an Android notification, not a telephone-number call. Android battery limits and force-stop can prevent or delay reminders.

Saving updated preferences reschedules local alarms. Sign-out/pause cancels local invitations. Schedules are device-local and restored after reboot; enable invitations on the one device intended to receive them.

## Build
Requires Java, Android SDK platform 35/build tools 35.0.0 and their accepted licenses:

```bash
export ANDROID_SDK_ROOT=/path/to/android-sdk
bash android/build.sh
```

Output: `android/dist/Asikon.apk` (ignored by Git). `ANDROID_PLATFORM_JAR`, `ANDROID_BUILD_TOOLS` and optional `ECJ_JAR` support an existing toolchain. By default the script uses a private local development signing key. For controlled upgrades set `APK_KEYSTORE` and `APK_KEY_ALIAS` and preserve that key; do not commit it.

Cloudflare requires server-only `GEMINI_API_KEY` and/or `GROQ_API_KEY` secrets, plus the existing `SUPABASE_SERVICE_ROLE_KEY`, Supabase URL and publishable key. Set them with `wrangler secret put GEMINI_API_KEY` and `wrangler secret put GROQ_API_KEY`; never put them in Git, `wrangler.jsonc`, the browser, or chat. Gemini is tried first (`GEMINI_MODEL=gemini-3.8-flash`); Groq is the fallback (`GROQ_MODEL=openai/gpt-oss-20b`). The Vercel web API proxies authenticated AI requests to the Cloudflare Worker; set `ASIKON_AI_WORKER_URL` only if the Worker hostname changes. Raw audio is handled by Android/browser speech services and is not recorded or uploaded by Asikon. Transcribed text and limited study context go to the selected AI provider only after explicit consent.

## Public download URL

The stable public APK link is:

`https://asikon.vercel.app/download/android`

The landing page routes this URL to the latest `docs/about-static/Asikon.apk` committed to the repository. The download response uses `no-store` caching and is bypassed by the service worker, so browsers should not keep serving a previously cached APK.

This URL does **not** compile a new APK automatically. For each Android release, rebuild the app and replace `docs/about-static/Asikon.apk`. To allow an update to install over an existing installation, sign it with the same preserved private keystore and alias. Do not use a newly generated local debug key for a release upgrade. The currently committed APK remains a development artifact, not a production release.

The web app is served from the single canonical landing site at `https://asikon.vercel.app/`; `/student` opens the current deployed web app.

## Validation remaining
The earlier baseline APK built and passed signature verification. The updated native speech bridge in this branch has not yet been rebuilt or signed. Real microphone/device speech, background/lock-screen behavior, actual notification delivery, 15-minute timing and next-day continuity require physical-phone testing. This artifact is not a production release.
