# Experiment and validation status

**Scope confirmed 2026-12-22:** StudyChat, OULAD and their pooled common assessment features; separate fixed CoMTA correctness evaluation. MathDial remains excluded. Original historical experiments below are preserved.

| Component | Status |
|---|---|
| OULAD Logistic Regression, Random Forest, XGBoost at 14 and 28 days | Completed on official data. |
| CoMTA fixed BKT | Evaluation completed on official annotations. Fitting is prohibited by the supplied license. |
| DKT, full AKT and LLMKT | Pending. Neural fitting requires authorized data or independently pretrained models. No LLM credential was configured. |
| Streamlit application | Eight views and the two-day check-in passed the browser smoke test. |
| Teacher audit | Local save tested against a temporary database. No real audit has been recorded. |
| Real calls and quantitative learning impact | Future study. |
| Institutional report format | Standard draft used pending the university template. |

## Latest research update · 22 December 2026

- StudyChat audit matched 175 learners; historical student split 88/26/26/35. Three training sources (StudyChat, OULAD and pooled common features) were assessed on both previously evaluated historical holdouts. The endpoint is the next observed assignment score below 80%, not final failure or withdrawal. See [shared results](shared_results.json).
- Controlled computer-science short-answer prototype: 12 authored questions and 8/8 synthetic tests; no new learner validation or CoMTA training. See [prototype](conversational_prototype.json).
- Development-only probability calibration: five student-grouped folds and four functional regression tests. For StudyChat, high false-alert rates remain unresolved. See [calibration summary](calibration_summary.md).
- OULAD course sensitivity used 2,000 paired student-cluster bootstrap resamples. Course-specific day-14/day-28 recall was 75.64%/75.17%; differences relative to the optimized global threshold remain uncertain. See [sensitivity report](risk_sensitivity.md).
- No new independent external test, verified teacher review, actual student outcome trial or production risk API has been completed. Markdown is newer than the existing thesis PDF/DOCX exports.

## Reproducibility checks

- Reran dataset checksum verification, OULAD training and fixed CoMTA BKT evaluation from a fresh project directory. Both metrics CSVs matched the reference runs byte for byte.
- Browser automation opened all eight views, confirmed an incorrect answer was retained for follow-up, confirmed a correct answer removed it, and added a mapped CoMTA concept to the synthetic profile.
- Four automated research checks passed. The teacher rubric persistence check uses a temporary database.
- Primary publisher metadata was checked for the five DOI references and the arXiv DKT reference.

## 48-hour research release · 21 December 2026

**What would a teacher see after two weeks?** In a historical test, 4,049 of 9,233 course enrollments would trigger an alert. Of those, 2,184 ended in failure or withdrawal and 1,865 ended in a pass or distinction. Another 1,666 adverse outcomes were missed. An alert alone cannot establish a need for help. Keep support available without an alert.

| Checkpoint | Enrollments | ROC-AUC (95% interval) | Recall | Precision | Missed | False alerts |
|---|---:|---|---:|---:|---:|---:|
| Day 14 | 9,233 | 0.660 (0.649–0.671) | 56.7% | 53.9% | 1,666 | 1,865 |
| Day 28 | 9,095 | 0.674 (0.663–0.685) | 57.7% | 54.3% | 1,571 | 1,802 |

These are separate eligible cohorts, so the difference does not isolate the effect of waiting. Each includes registrations by day zero without a recorded withdrawal before its cutoff. Only earlier activity and submissions are used. The same five features as the original benchmark feed standardized logistic regression, fitted on 2013B/J after excluding every 2014J test student at that cutoff. Threshold 0.50 was fixed. Intervals resample test students with replacement 1,000 times, keeping each student's enrollments together and the fitted model fixed. The historical sample overlaps the earlier benchmark dataset. This is an exploratory temporal check, not external validation.

Reproduce from research/ with python -m src.datasets then python -m src.impact_audit. Compare evaluation/temporal_audit.json with the temporal section in snapshot.json. Source: Kuzilek, Hlosta & Zdrahal, OULAD, https://doi.org/10.24432/C5KK69. Existing common-cohort benchmarks remain separate.

### Work sequence and evidence boundaries

1. Hours 0–12. Verify source hashes and reproduce the existing metrics. Both aggregate metrics CSVs matched in an isolated rerun. No CoMTA fitting.
2. Hours 12–24. Evaluate cutoff-specific eligibility, student separation, missed cases and false alerts. Results above.
3. Hours 24–36. Review bilingual explanations, test the public report and prepare an optional support workflow. Example invitation in Bangla — “এই সপ্তাহের কোন টপিকটা কঠিন লেগেছে? চাইলে আমরা একসঙ্গে একটা উদাহরণ করতে পারি।” A learner may decline or request help without an alert. Never use the score for grading or restricting access.
4. Hours 36–48. Publish aggregate results, limitations and draft study design. No identified records, demographic fairness claim or learning-gain estimate.

### Proposed local study, pending institutional approval

Before recruitment, document consent, provider disclosure, retention, deletion and withdrawal procedures. Obtain independent teacher reviews of 50 distinct feedback reports with two ratings per report, preserving disagreements and reporting safety failures separately. Do not count demonstrations. Use a single course, baseline assessment, random allocation and equivalent materials and practice time. Compare personalized follow-up against standard feedback. Predefine the smallest worthwhile difference and calculate sample size before recruitment. Primary outcome is the six-week post-test adjusted for baseline, analyzed by assigned group with a confidence interval. Check retention two weeks later, missing outcomes, teacher workload and unwanted contacts. Local support effectiveness remains unknown.
