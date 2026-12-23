# ASIKON research (independent from student application)

**Conference update (22 December 2026):** [Latest results, methodology, and reproduction code](conference-2026/README.md). OULAD 60/20/20 historical experiments and exploratory CoMTA evaluation; real-student validation pending. Older sections below describe historical benchmarks.

**Current scope, confirmed 21 December 2026:** CoMTA (Track A), OULAD (Track B). MathDial removed. No changes to original benchmark numbers; the thesis is a draft, not a finished study.

| Folder | Content |
|---|---|
| src, app, requirements.txt | Python benchmark pipeline and private Streamlit demo |
| data, models, evaluation | Local input license, trained OULAD models, aggregate evaluation metrics and manifests |
| research_protocol | Teacher review protocol, submission gates and gaps |
| thesis, presentation, figures, notebooks | Academic draft, defense assets and analysis |
| public | Public research overview, snapshot generator and milestone statuses |
| web-demo | Preserved synthetic browser research demo, built at legacy /research.html |
| tests, scripts | Research-specific verification and export |

Student account application is still `docs/student-app/`, Supabase schema is unchanged. The prior independent Android study pilot remains in `pilot/`, importing this research code; it is not the student app.

## Publish and update
Vercel's existing Git integration builds `docs` using `npm run build -- --landing`. The build reads the two canonical aggregate CSVs and run JSONs from `research/evaluation/` and the reviewed progress manifest `research/public/status.json`. It validates metrics and sample counts and embeds the snapshot in the root page. Each production Git deployment regenerates the research tabs atop the original bilingual landing page in docs/landing-page/index.html; do not edit results in HTML. Overview preserves that original landing content; /project.html retains the unmodified presentation. Existing /student and /download/android routes remain. Update status only when verified evidence is available. Teacher audits must never count fixtures.

Data source changes are included in Vercel builds when the project Git integration deploys the commit. If the project has an ignore-build rule, ensure it includes research/**. No raw dataset, identifying learner records, training artifacts, split files, or reviewer records are published by the new overview. CoMTA license restricts evaluation and publication of dataset/derivatives; verify rights before public dissemination. Aggregate benchmark summaries are already in the repository; this change does not add dataset content.

## Reproduce locally
```sh
cd research
python -m pip install -r requirements.txt
python -m src.datasets
python -m src.risk
python -m src.kt
python -m src.figures
python -m unittest discover -s tests -v
python -m streamlit run app/dashboard.py --server.port 3000
```

Full dataset reproduction requires authorized local inputs. Do not fit models on restricted CoMTA. To build the public overview independently: `node research/public/build.mjs /tmp/asikon-research` from the repository root.
