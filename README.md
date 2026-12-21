# Asikon

**Student web app:** https://asikon.asikon.workers.dev  
**Research paper overview:** https://asikon.vercel.app/
**GitHub:** https://github.com/biswasitofficial-svg/Asikon

Asikon is a web-first student learning application with a separate research workspace and preserved academic research assets. The Man Pro project is only a visual reference; it is not part of Asikon.

## Product structure

### Student application

The production student app is served by the Cloudflare Worker. Its source is isolated in `docs/student-app/`; the active browser entry is `docs/student-app/index.html` and the bundle entry is `docs/student-app/src/main.js`.

The student app has exactly five navigation destinations:

1. **Home** — the only dashboard: Daily Call, tasks, approved call reports and progress.
2. **Learning** — courses, topics, practice and notes.
3. **Chat** — the only chat page. Daily Check-in and AI Tutor are modes within this page.
4. **More** — secondary study tools, help and research.
5. **Profile** — account, study preferences, reminders and data controls.

The primary navigation has Home, Learning, Chat and More. Account, privacy and security belong to Settings. Profile opens from the header or chat sidebar. Chat uses the same bottom bar frame for its composer. Do not add a second Chat/AI Chat destination.

### Landing page

The public research overview is built from `research/public/` and verified aggregate metrics in `research/evaluation/`. It is served at the root of Vercel. The original project presentation remains accessible at `/project.html` from `docs/landing-page/`. The Cloudflare production workflow deploys only the student app. Vercel's project root remains `docs/`; `docs/vercel.json` selects the optional landing build.

### Research workspace

The separate [Research Workspace](https://asikon.asikon.workers.dev/research.html) presents benchmark evidence and research demonstrations. It is not the student's authenticated learning record and must not be joined to a real student identity without an approved, documented study design.

### Research and pilot assets

The Python research pipeline, model artifacts, evaluation evidence, figures, thesis, presentation and Android pilot are retained separately from the student web app. The Android pilot is a distinct research system, not the current student web app packaged as a native app.

## Repository map

| Path | Purpose |
|---|---|
| `docs/student-app/` | Production student app source, Cloudflare Worker, API adapters and browser assets |
| `research/public/` | Public research paper overview and aggregate snapshot build |
| `docs/landing-page/` | Original project presentation and media |
| `docs/` | Shared npm tooling, build scripts, tests configuration and deployment configs |
| `supabase/migrations/` | Asikon-prefixed database schema, policies and RPCs |
| `research/src/` | Python research and model pipeline |
| `research/data/` | Dataset license and local dataset location; raw data is not committed |
| `research/models/` | Exported research model artifacts |
| `research/evaluation/` | Aggregate metrics, run manifests and experiment status |
| `research/figures/` | Research plots, architecture and screenshots |
| `research/app/` | Private Streamlit research prototype |
| `research/thesis/` | Thesis draft in Markdown, DOCX and PDF |
| `research/presentation/` | Defense slides, PDF and speaking notes |
| `research/research_protocol/` | Teacher-review protocol and blank review template |
| `pilot/` | Separate Android university study pilot and backend |
| `tests/` | Web, database-isolation and research regression tests |
| `research/scripts/` | Research export and review-analysis utilities |

See [Project structure and build boundaries](docs/README.md), [deployment guide](docs/DEPLOYMENT.md), [Phase 1 notes](docs/PHASE1.md), and [research workspace guide](docs/RESEARCH_WORKSPACE.md).

## Run the student web app

Use Node.js 22. From the repository root:

```bash
cd docs
npm ci
npm test
npm run build
npm run verify:build
```

The production-ready browser bundle is written to `docs/dist/` (ignored by Git). To build the separate Vercel landing page and its student-app route:

```bash
npm run build -- --landing
npm run verify:build
```

For a static shell preview only, run `python -m http.server 8000 --directory dist` after building. A static file server does not execute the authenticated Cloudflare API routes.

## Run the Python research pipeline

Use Python 3.12 from the research directory:

```bash
cd research
python -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m src.datasets
python -m src.risk
python -m src.kt
python -m src.figures
python -m unittest discover -s tests -v
python -m streamlit run app/dashboard.py --server.port 3000
```

CoMTA's supplied license permits internal non-commercial evaluation but prohibits training, redistribution and production use. The committed CoMTA result is a fixed-parameter BKT evaluation; do not train on or redistribute the restricted data. DKT, full AKT and LLMKT results remain pending. See [the license](research/data/COMTA_LICENSE.txt) and [experiment status](research/evaluation/Run_Status.md).

The OULAD experiments use first-14-day and first-28-day features, student-disjoint evaluation, and the committed Logistic Regression, Random Forest and XGBoost artifacts. The two datasets represent different populations; do not present them as records from the same students.

## Deployment and release safety

- Cloudflare's project root is `docs/`; Worker entry point: `docs/student-app/worker.mjs`; build command: `npm ci && npm run build`; output directory: `dist`.
- Vercel's project root remains `docs/`; the landing page source is in `docs/landing-page/`.
- Supabase objects are Asikon-prefixed. Do not modify shared authentication or another application's records.
- Keep Supabase service-role and AI provider credentials in Cloudflare's encrypted Worker secrets only. Never commit secrets.
- A successful preview build is not production approval. Verify email confirmation/reset, a real test-account journey, account isolation, deletion boundaries and AI configuration before production rollout.
- Do not collect real learner records in a public demonstration or research workspace without the required consent, privacy, retention and institutional approvals.

## Separate Android pilot

The university pilot setup, APK build instructions, HTTPS backend and study checklist are documented in [`pilot/README.md`](pilot/README.md).

## Current Home, voice and teacher-support update

Home provides a compact daily overview with bounded cloud loading. Dashboard → Teacher supports verified-teacher linking, explicitly shared reports and independent rubric feedback. Learning → Revision lists unresolved practice questions. See the [implementation checklist](docs/IMPLEMENTATION_CHECKLIST.md) for completion and release gates.

The new [Asikon Android application](android/README.md) uses the current web app and Supabase account, with opt-in daily invitations and foreground AI voice check-ins. It is separate from the older research pilot. Physical-device/provider validation remains pending.

The paper/thesis is still a draft. See the [submission checklist](research/research_protocol/SUBMISSION_CHECKLIST.md); no new model training, teacher audit or learning-outcome study is claimed.

## Timestamped development history

See [DEVELOPMENT_LOG.md](DEVELOPMENT_LOG.md) for dated engineering changes, code/commit citations, verification results and remaining limitations. [AGENTS.md](AGENTS.md) requires this record to be updated with future changes.
