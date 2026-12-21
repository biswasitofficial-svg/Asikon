# Asikon Research Workspace

Exact approved title from the supplied execution pack: **Early Academic Risk Prediction and Personalized Proactive Feedback Through Conversational Knowledge Tracing**.

## Run
From the repository root:
```bash
python -m http.server 8000 --directory docs
```
Open http://localhost:8000/ for the five-page student application (Home, Learning, Chat, Dashboard, Profile), or http://localhost:8000/research.html for the separate nine-view Research Workspace. The student app uses authenticated Supabase records. The research page uses a synthetic browser-local profile and aggregate committed metrics; the two data stores are not joined to a real student identity.

Private Python prototype:
```bash
cd research
python -m pip install -r requirements.txt
python -m streamlit run app/dashboard.py --server.port 3000
```
Only locally authorized CoMTA evaluations may expose row-level examples; the public repository ships aggregate metrics only. Run the documented dataset and evaluation pipeline to regenerate authorized local outputs. OULAD private inference can use the saved model files directly. Do not distribute the CoMTA raw dataset or derived row-level data.

## Requirements and status
- Five-page student application with a single Chat route and Dashboard tabs; separate nine-view research workspace. Project Overview, Student Dashboard, Knowledge Tracing, Academic Risk, Personalized Feedback, Daily Check-in, Task and Progress Log, Teacher Validation, Evaluation Results.
- CoMTA: fixed BKT, 5 dialogue-level folds, 624 usable turns; 164 knowledge components. Internal evaluation only, not training. Public web view displays aggregate evidence already committed; authored exercises provide a separate live fixed-BKT illustration, not a CoMTA learner or training result.
- OULAD: 14/28-day exclusive cutoffs, 5,457 held-out enrollments, three model families in both windows. Browser inference from original exported model artifacts, no learner data shipped.
- The synthetic profile combines demo practice evidence and selected OULAD risk output without identity matching. Risk threshold 0.5 is illustrative, not calibrated for intervention decisions.
- Rule-based feedback covers higher/lower risk and weak/no identified concept; unknown risk remains unknown. Includes evidence/reason, task, completion criterion, next adjustment. Curated references require approval for institutional use.
- 15-minute browser-open text check-in timer plus local study/confidence/progress summary and timestamped task log. No telephony or LLM claim.
- The public rubric is explicit test-only; actual reviews belong in an approved private service. Teacher-review protocol and blank CSV are in `research/research_protocol/`. No verified teacher audits or learning outcome improvement are claimed.
- DKT, full AKT, LLMKT remain pending; no fabricated results. CoMTA licensing prohibits training, redistribution, and production use.
- Original models, research evaluation, figures, thesis, presentation and pilot are unchanged. The supplied DOCX exact title has a shorter form than the existing thesis draft; this UI uses the supplied exact title. Reconcile the thesis and presentation titles with the supervisor separately.

## Checks
```bash
node tests/web_models.test.mjs
node tests/original_web_demo.test.mjs
node tests/research_workspace.test.mjs
python tests/research_browser_smoke.py
python research/scripts/analyze_teacher_reviews.py research/research_protocol/teacher_reviews_blank.csv
```
Browser test requires Python Playwright and working Chromium. Private Streamlit test requires installed Python requirements and authorized dataset outputs. Real-phone visual QA remains pending.
