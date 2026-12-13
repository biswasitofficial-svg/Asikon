# Asikon

**Student web app:** https://asikon.com/  
**Temporary landing page:** https://asikon.vercel.app/  
**GitHub:** https://github.com/biswasitofficial-svg/Asikon

Asikon is a web-first student learning application with a separate research workspace and preserved academic research assets. The Man Pro project is only a visual reference; it is not part of Asikon.

## Product structure

### Student application

The active web app is served by the Cloudflare Worker from [`docs/`](docs/) at `https://asikon.com/`. Vercel uses the same project root only for the temporary landing page at `https://asikon.vercel.app/`.

The student app has exactly five navigation destinations:

1. **Home** — daily focus, check-in and next tasks.
2. **Learning** — courses, topics, practice and notes.
3. **Chat** — the only chat page. Daily Check-in and AI Tutor are modes within this page.
4. **Dashboard** — one page with Overview, Planning and Progress tabs.
5. **Profile** — account, study preferences, reminders and data controls.

The primary navigation has Home, Learning, Chat and Dashboard. Profile opens from the header or chat sidebar. Chat uses the same bottom bar frame for its composer. Do not add a second Chat/AI Chat destination.

### Research workspace

The separate [Research Workspace](https://asikon.vercel.app/research.html) presents benchmark evidence and research demonstrations. It is not the student's authenticated learning record and must not be joined to a real student identity without an approved, documented study design.

### Research and pilot assets

The Python research pipeline, model artifacts, evaluation evidence, figures, thesis, presentation and Android pilot are retained separately from the student web app. The Android pilot is a distinct research system, not the current student web app packaged as a native app.

## Repository map

| Path | Purpose |
|---|---|
| `docs/` | Student web app/Worker, temporary Vercel landing build, research workspace and deprecated Vercel API handlers |
| `docs/src/` | Source modules bundled into the student app |
| `docs/api/` and `docs/lib/` | Authenticated Vercel API functions and shared server helpers |
| `supabase/migrations/` | Asikon-prefixed database schema, policies and RPCs |
| `src/` | Python research and model pipeline |
| `data/` | Dataset license and local dataset location; raw data is not committed |
| `models/` | Exported research model artifacts |
| `evaluation/` | Aggregate metrics, run manifests and experiment status |
| `figures/` | Research plots, architecture and screenshots |
| `app/` | Private Streamlit research prototype |
| `thesis/` | Thesis draft in Markdown, DOCX and PDF |
| `presentation/` | Defense slides, PDF and speaking notes |
| `research_protocol/` | Teacher-review protocol and blank review template |
| `pilot/` | Separate Android university study pilot and backend |
| `tests/` | Web, database-isolation and research regression tests |
| `scripts/` | Research export and review-analysis utilities |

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

The production-ready browser bundle is written to `docs/dist/` (ignored by Git). To run the student Worker locally, use Wrangler from `docs/` with the required Worker variables/secrets. To preview the temporary landing page, use Vercel's local development server:

```bash
cd docs
npx wrangler dev
# For the Vercel landing preview instead:
npm run build -- --landing
vercel dev
```

For a static shell preview only, run `python -m http.server 8000 --directory dist` after building. A static file server does not execute the Cloudflare Worker API routes.

## Run the Python research pipeline

Use Python 3.12 from the repository root:

```bash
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

CoMTA's supplied license permits internal non-commercial evaluation but prohibits training, redistribution and production use. The committed CoMTA result is a fixed-parameter BKT evaluation; do not train on or redistribute the restricted data. DKT, full AKT and LLMKT results remain pending. See [the license](data/COMTA_LICENSE.txt) and [experiment status](evaluation/Run_Status.md).

The OULAD experiments use first-14-day and first-28-day features, student-disjoint evaluation, and the committed Logistic Regression, Random Forest and XGBoost artifacts. The two datasets represent different populations; do not present them as records from the same students.

## Deployment and release safety

- Cloudflare Workers serves the student app from `docs/` at `https://asikon.com/`; Vercel's project root is also `docs/` but its build command is `npm run build -- --landing` and publishes only the temporary landing page and research workspace.
- `docs/api/` and `docs/lib/` contain deprecated Vercel API handlers; the production student app uses `docs/worker.mjs`.
- Supabase objects are Asikon-prefixed. Do not modify shared authentication or another application's records.
- Keep Supabase service-role and OpenAI credentials in Cloudflare Worker Secrets only. Never commit secrets.
- A successful preview build is not production approval. Verify email confirmation/reset, a real test-account journey, account isolation, deletion boundaries and AI configuration before production rollout.
- Do not collect real learner records in a public demonstration or research workspace without the required consent, privacy, retention and institutional approvals.

## Separate Android pilot

The university pilot setup, APK build instructions, HTTPS backend and study checklist are documented in [`pilot/README.md`](pilot/README.md).

## Current Home, voice and teacher-support update

Home provides a compact daily overview with bounded cloud loading. Dashboard → Teacher supports verified-teacher linking, explicitly shared reports and independent rubric feedback. Learning → Revision lists unresolved practice questions. See the [implementation checklist](docs/IMPLEMENTATION_CHECKLIST.md) for completion and release gates.

The new [Asikon Android application](android/README.md) uses the current web app and Supabase account, with opt-in daily invitations and foreground AI voice check-ins. It is separate from the older research pilot. Physical-device/provider validation remains pending.

The paper/thesis is still a draft. See the [submission checklist](research_protocol/SUBMISSION_CHECKLIST.md); no new model training, teacher audit or learning-outcome study is claimed.

## Timestamped development history

See [DEVELOPMENT_LOG.md](DEVELOPMENT_LOG.md) for dated engineering changes, code/commit citations, verification results and remaining limitations. [AGENTS.md](AGENTS.md) requires this record to be updated with future changes.

The student UI uses a pure-black canvas and compact Profile sections. Navigation retains the current screen while loading and reuses recent route data in memory; account changes and successful mutations invalidate that cache.
