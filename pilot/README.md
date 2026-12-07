# Study Check-in · Android university pilot

The Android APK uses a native daily alarm and an HTTPS-hosted app interface. The API runs the saved OULAD Logistic Regression, Random Forest and XGBoost classifiers when a participant submits an activity window. BKT updates concept estimates after each locally authored practice answer, using fixed parameters and no CoMTA records. The mobile app uses participant histories rather than benchmark examples.

## Install and connect

1. Use the signed **Study-Check-in.apk** on an Android 8+ test device. This is a development-signed pilot build.
2. Enter your study server's HTTPS origin in the app. Give participants this origin and a separate invite code through the study's approved process.
3. Enroll using the invite, pick a time in Settings and enable Android notifications and exact alarms for timely delivery. Without exact alarms, Android can delay delivery. A force-stopped app may need to be reopened to restore scheduled reminders.
4. When the Android incoming check-in notification appears, **Answer** opens the voice session. On first use, grant microphone permission. Decline dismisses that day's invitation. A reminder expires at two minutes and the next day stays scheduled.
5. A voice check-in closes after 15 minutes while the app is active. At 14 minutes it asks the AI to summarize. Students can edit and explicitly save the AI draft. The student can also type a summary or complete a practice question. A later check-in receives recent summaries and unresolved practice topics.
6. In **Risk**, enter the observed features for course days 0–13 or 0–27. Do not include activity from after the window. Models output research estimates from OULAD and require local validation before use in student decisions. LMS ingestion is manual in this pilot.

## Deploy the pilot backend

Use a private, team-managed server with Docker Compose and an approved HTTPS domain. The Cloud preview is for individual demonstration with synthetic test entries. It is not the deployment for real research records.

```bash
cd /path/to/Early_Academic_Risk_Research
cp pilot/.env.example pilot/.env
# Edit pilot/.env to set PILOT_DOMAIN and the server-side OPENAI_API_KEY.
docker compose --env-file pilot/.env -f pilot/compose.yaml up -d --build
docker compose --env-file pilot/.env -f pilot/compose.yaml exec app python -m pilot.manage teacher-key
docker compose --env-file pilot/.env -f pilot/compose.yaml exec app python -m pilot.manage invite P-001 --teacher
```

The last command prompts for the teacher token and returns a one-time student invite. Omit `--teacher` for a student without a teacher assignment. Teachers enter their token at `/teacher.html`. A teacher sees only the shortlists of assigned students who actively enable sharing. Retraction removes access immediately. The APK contains no provider secret. Keep the deployment's SQLite volume persistent and its backups under the study's access controls.

The voice endpoint exchanges WebRTC SDP with OpenAI Realtime. Audio goes to the voice provider during the call. This application stores no audio and no full transcript. It saves consent timestamp, pseudonymous study alias, practice correctness, participant-approved summaries, and risk estimates. The participant can delete those records from Settings. Use the approved study consent and institution-specific provider and retention terms before inviting participants. Avoid identifiable data in summaries.

## Research pilot checklist

- Verify on a physical Android phone that lock-screen notifications arrive at the chosen time, Answer starts audio, Decline dismisses the call, and pausing cancels it. Try a time-zone change and a reboot. Test under the institution's device settings.
- Confirm real voice provider connectivity in Bangla and English, microphone permission, disconnect handling, and session summary. Test the 15-minute limit with a real device kept active.
- With a consenting adult student, run one check-in today and another tomorrow. Observe whether the previous summary is reflected and whether the practice shortlist follows the actual answers. Test sharing controls with the assigned teacher account.
- Keep pilot evidence separate from public-data model benchmarks. Document audio failures, missed invitations, the teacher review rubric, and the count of verified actual reviews. Claims about improvement require study data.

## Build the APK yourself

JDK 17+ and Android SDK platform 35 plus Build Tools 35.0.0 are required. Set `ANDROID_SDK_ROOT`, then run `pilot/android/build.sh` from the repository root. The script generates a local signing key by default. For a controlled distribution maintain your own signing key via `APK_KEYSTORE` and `APK_KEY_ALIAS`. Retain the same key for app upgrades.

For local server development use `python -m pip install -r pilot/requirements.txt` followed by `python -m uvicorn pilot.server:app --port 3000`. Android requires HTTPS for connecting and accessing the microphone. The system/API tests use `python -m unittest discover -s pilot/tests -v`.
