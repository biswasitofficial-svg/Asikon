# Early Academic Risk Research

**Live web app: [https://asikon.vercel.app/](https://asikon.vercel.app/)**

An OULAD training pipeline, a CoMTA evaluation pipeline and a Streamlit research prototype for proactive academic support in higher education.

## Start here

Use Python 3.12. Run commands from this folder. The existing evaluation CSVs let you start the app before training. For reproducibility, use the dataset downloader and retrain.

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

CoMTA's shipped license limits its use to internal non-commercial model evaluation and expressly prohibits model training, redistribution, and production use. The default run evaluates fixed BKT parameters without fitting them on CoMTA. The five folds organize held-out evaluation; they are not used for parameter selection. Review [the delivered license](data/COMTA_LICENSE.txt) before sharing any CoMTA material.

A training-capable implementation is present for separately sourced datasets with confirmed training rights and the same schema. The CLI rejects the official CoMTA release in fitting mode. DKT and the compact attention baseline require CPU PyTorch.

```bash
python -m pip install torch==2.15.0 --index-url https://download.pytorch.org/whl/cpu
python -m src.kt --csv /path/to/authorized.csv --fit-authorized-data --neural
```

Run `python -m src.publication` to regenerate the thesis and defense files after metrics change. For the optional browser check and screenshot regeneration, start Streamlit on port 3000 and run `python -m pip install playwright` and `python tests/browser_smoke.py`. The script uses Chromium at `/usr/bin/chromium`.

## Data and protocol

- [Official CoMTA annotations and code](https://github.com/umass-ml4ed/dialogue-kt/tree/c61f335f89005161b6ef439872cc1735bee26745). Dialogue IDs define five folds. Correctness and concept tags come from the official annotations. The final observed CoMTA answer uses the published loader's human outcome override where present. All other eligible turns use the released annotations. Teacher and student text are excluded from the baseline feature vectors. The experiment assumes access to the current turn's concept tags.
- [Official OULAD](https://doi.org/10.24432/C5KK69). Fail and Withdrawn are positive. Pass and Distinction are negative. Both windows use enrollments registered at course start and active through the start of day 28 to compare models on one cohort. Earlier withdrawals are outside this comparison. Feature cutoff is exclusive. Scores are omitted because the dataset does not establish when results became visible. Training and test students are disjoint. The models use fixed hyperparameters.
- DKT, full AKT and LLMKT evaluations are pending. The available AKT-style code is a simplified causal distance-decayed model for datasets with fitting rights. CoMTA is a small, annotated math dialogue benchmark and generalization to university courses is untested.
- The two datasets describe different populations. The simulated profile visibly identifies its synthetic status and identifies real held-out model outputs by source. The demo's curated math exercises are illustrative. Reviews require real submission and count as human study evidence only after the research team verifies the protocol and reviewer.

## Files

- `src/kt.py`, `src/neural.py`, and `src/risk.py` train and export models.
- `evaluation/` contains metrics, probabilities, group split manifests, and dataset provenance.
- `figures/` contains evaluation plots, the architecture diagram, and browser screenshots.
- `thesis/` contains the English thesis draft in Markdown, DOCX, and PDF.
- `presentation/` contains the 15-slide editable deck, PDF, speaking notes, and defense Q&A.

## Check-in demo

Open **Academic Risk** to select a held-out example. Add its output to the synthetic profile. In **Daily Check-in**, answer the fraction question incorrectly, open **Personalized Feedback**, then return to the check-in and enter `5/6`. The concept leaves the shortlist. Check-ins use session state. Teacher submissions persist locally in `evaluation/reviews.sqlite3`. Use aliases and keep this research demo isolated when collecting reviews. Current feedback uses deterministic curated material. No live LLM endpoint, Android application, or telephony service is required.

The backup archive omits raw datasets, the local review database, and row-level CoMTA evaluation files. Restore local CoMTA views by running `python -m src.datasets` and `python -m src.kt` under its internal evaluation terms.

## Android university study pilot

The Android app, model-serving backend, and private HTTPS deployment are documented in [pilot/README.md](pilot/README.md).

## Asikon web-first research preview

**[Live web app (Vercel)](https://asikon.vercel.app/)**

[Original public design reference](https://asikon-study-checkin.meshedazure64.chatgpt.site/)

The English, mobile-first browser demo in [docs/](docs/) retains Asikon's original three student screens and adds a separate [Research Workspace](https://asikon.vercel.app/research.html) with nine views following the supplied execution pack. The separate Man Pro project served only as a visual reference. Home provides a daily practice check-in and an open-browser reminder; Chat offers curated questions, answer feedback and saved study notes; Student Dashboard shows attempts, topics to revisit, notes and 14/28-day OULAD logistic regression risk estimates. The interface uses local browser storage and does not require sign-in. This is a research demonstration, not a validated clinical assessment or an automated academic decision system. No live AI voice, teacher portal, real participant enrollment or cross-device synchronization is included in this public web demo.

The six trained OULAD model artifacts, evaluation evidence, figures, thesis, presentation and Android pilot remain preserved. The web workspace runs all three risk models, displays CoMTA aggregate evidence, and supports synthetic BKT, transparent feedback, simulated check-ins, progress tracking and an explicitly unverified teacher rubric. The private Streamlit prototype also includes the task/progress view and updated rubric. See [Research Workspace instructions](docs/RESEARCH_WORKSPACE.md) and [teacher validation protocol](research_protocol/teacher_review_protocol.md). CoMTA evaluation and neural model limitations are documented above. Existing browser model exports for all three OULAD classifiers are retained for reproducibility, while the restored UI uses Logistic Regression as originally specified.

Run locally from the repository root:

```bash
python -m http.server 8000 --directory docs
# Open http://localhost:8000
node tests/web_models.test.mjs
node tests/original_web_demo.test.mjs
node tests/research_workspace.test.mjs
# Optional: python tests/research_browser_smoke.py
```

Vercel is connected to GitHub and deploys the static `docs/` directory on pushes to the production branch. GitHub Pages can likewise serve `main` → `/docs`. See [deployment notes](docs/DEPLOYMENT.md). Do not collect real learner records in this public static deployment.
