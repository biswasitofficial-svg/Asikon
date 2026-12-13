# Asikon Android development application

This application opens the canonical student app origin from `docs/app-config.mjs` and uses the same Supabase login and `asikon_` tables as the web app. `android/build.sh` reads `APP_ORIGIN` from that shared config and generates the Java constant at build time. It does not use the separate `pilot/` backend or SQLite identities.

## Student flow
1. Install the development APK on a controlled test device, sign in, and open Profile.
2. Select check-in time/timezone and enable **Android daily voice invitations**. Save preferences.
3. Allow notifications. Exact-alarm permission improves timing; approximate alarms are used otherwise.
4. Answer the daily invitation, review voice-processing information, and explicitly start the conversation. Decline dismisses today's invitation.
5. Keep Asikon visible during the session. End at any time or after the 15-minute limit. Review/edit and explicitly approve the summary before saving it.

Only approved summaries persist. Audio goes directly to the configured voice provider and is not recorded by Asikon. Do not enroll real research participants without the approved study/provider/retention disclosures. An invitation is an Android notification, not a telephone-number call. Android battery limits and force-stop can prevent or delay reminders.

Saving updated preferences reschedules local alarms. Sign-out/pause cancels local invitations. Schedules are device-local and restored after reboot; enable invitations on the one device intended to receive them.

## Build
Requires Java, Android SDK platform 35/build tools 35.0.0 and their accepted licenses:

```bash
export ANDROID_SDK_ROOT=/path/to/android-sdk
bash android/build.sh
```

Output: `android/dist/Asikon.apk` (ignored by Git). `ANDROID_PLATFORM_JAR`, `ANDROID_BUILD_TOOLS` and optional `ECJ_JAR` support an existing toolchain. By default the script uses a private local development signing key. For controlled upgrades set `APK_KEYSTORE` and `APK_KEY_ALIAS` and preserve that key; do not commit it.

The free tutor uses device speech and the authenticated Supabase practice bank. Free-form model replies require the student Worker’s AI binding, service-role secret and server setting `ASIKON_FREE_AI_VERIFIED=true` after confirming a Workers Free account. Guided chat works with the publishable key and signed-in session. The UTC limits are 20 chat messages and one 15-minute call per student per day. Reopening an interrupted call on its original device resumes the remaining time.

## Public download URL

The stable public APK link is:

`https://asikon.vercel.app/download/android`

The landing page routes this URL to the latest `docs/about-static/Asikon.apk` committed to the repository. The download response uses `no-store` caching and is bypassed by the service worker, so browsers should not keep serving a previously cached APK.

This URL does **not** compile a new APK automatically. For each Android release, rebuild the app and replace `docs/about-static/Asikon.apk`. To allow an update to install over an existing installation, sign it with the same preserved private keystore and alias. Do not use a newly generated local debug key for a release upgrade. The currently committed APK remains a development artifact, not a production release.

The student app is served by the Cloudflare Worker at `https://asikon.com/`. The Vercel site `https://asikon.vercel.app/` is the temporary landing page; its legacy `/student` route redirects to the app. Previously installed APKs still use `asikon.asikon.workers.dev`; the Worker keeps that origin available for Android WebView traffic and its API calls.

## Validation remaining
The APK has built and passed signature verification. Real microphone/provider connectivity, background/lock-screen behavior, actual notification delivery, 15-minute device timing and next-day memory require physical-phone testing. This artifact is not a production release.
