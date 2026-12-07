# Asikon Student Workspace

## Main navigation

The student experience has six main pages: Home, Learning, Chat, AI Chat, Dashboard and Profile.

- **Home:** daily goal, recommended topic, quick access to learning and study planning.
- **Learning:** five starter mathematics topics with authored questions, hints and worked explanations.
- **Chat:** guided, rule-based practice conversation. Student answers are checked against the authored exercise set and saved locally.
- **AI Chat:** server-side OpenAI Responses API integration. It requires `OPENAI_API_KEY` in Vercel project environment variables; no API key is shipped to browser code.
- **Dashboard:** Planning and Progress are combined into one page with top tabs for Overview, Planning and Progress. Planning includes the focus timer, tasks and reflections. Progress includes study time, accuracy, streak, weekly activity and topic summaries.
- **Profile:** local profile settings, daily goal, reminder, data export/import and deletion.

## Run locally

```bash
python -m http.server 8000 --directory docs
node tests/student_app.test.mjs
node tests/student_navigation.test.mjs
node --check docs/student-app.js
node --check api/ai-chat.js
```

## AI Chat setup

Set `OPENAI_API_KEY` as an encrypted environment variable in Vercel for Production and Preview, then redeploy. Optionally set `OPENAI_MODEL`; the default is `gpt-4.1-mini`. The browser calls `/api/ai-chat`; the function reads the key server-side and never returns it. If the key is absent, the page clearly reports that the AI tutor is not connected.

## Data and production boundary

The student app is currently a static preview. Profile, attempts, tasks, focus sessions, reflections and chat histories are stored in local browser storage on the current device. There is no student sign-in, managed database or cross-device synchronization yet. The guided Chat page uses deterministic authored questions; the AI Chat page only works after the server key is configured. Do not collect real student records in this public preview until authentication, data isolation, consent, retention, deletion and security controls are implemented.

The Research Workspace remains separate at `/research.html`. The private research pilot, original model artifacts, evaluation evidence, thesis and presentation are not merged into student accounts.
