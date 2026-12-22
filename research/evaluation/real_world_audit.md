# ASIKON — Real-world model and implementation audit
**22 December 2026 — decision: research prototype; not ready for autonomous student assessment or alerts.**

Original thesis scope preserved: StudyChat, OULAD and their comparable-feature experiment, plus CoMTA evaluation-only. No new dataset or new independent test outcomes were used. Historical replay is for reproducibility, not fresh confirmation. No individual student data is published.

## 1. Evidence verification

- StudyChat nested grouped CV was rerun from the supplied archive with the committed environment: output JSON byte-for-byte identical. 109 learners, 409 eligible assignments, 15 low scores from 14 learners. Three 3-fold repeats, 2 inner folds. Calibration (26 learners) and historical holdout (35 learners) excluded.
- OULAD historical 2014J temporal logistic experiment was replayed from the hash-verified archive; all stored aggregate fields, counts, and bootstrap intervals matched (float tolerance 1e-10). This was the previously observed cohort, not independent validation. No model was selected on this replay.
- Original CoMTA raw dataset and old per-row predictions/split CSVs are not present in the workspace. The fixed-BKT aggregate confusion matrix can be uniquely reconstructed from n, accuracy, precision and recall, but this is not a new CoMTA reproduction. The supplied license is internal non-commercial evaluation only.
- Python full suite initially passed 25/26, one legacy reproducibility test blocked because private `kt_split.csv` is absent (also requires `risk_split.csv` and `risk_predictions.csv`). Keep those artifacts local/private; never publish learner IDs to make a test pass. Final full suite: 27 of 28 passed, the same legacy private-artifact test remained blocked. New aggregate-audit tests passed 2 of 2.
- JavaScript parity: 48 vectors × three trained risk models, maximum numerical difference 1.7041821920305011e-7; legacy LR max 1.11e-16. Numerical parity does not measure prediction correctness, fairness, or learning outcomes. Six inconsistent vectors are now rejected at the UI/API boundary while underlying calculations still reproduce. Research workspace and upgraded bilingual hub DOM tests passed; Vercel production build, 49 required assets and 10 routing checks passed. Local Chromium launch was blocked (browser executable missing); this is not physical-phone verification.

## 2. Accuracy is not impact: what each model actually predicts

| Experiment | Target | Evidence/limitations |
|---|---|---|
| StudyChat | Observed assignment score below 80% | Rare positives; grade release timestamps and true prediction-before-submission not established |
| OULAD shared scores / pooled | Same low-assignment-score proxy | Not final risk or concept mastery; populations/grade distributions differ |
| OULAD early risk | Final Fail/Withdrawn from pre-cutoff VLE behavior | Retrospective temporal evaluation; possible optional check-in, not diagnosis |
| CoMTA fixed BKT | Correctness of annotated dialogue turns | Fixed parameters, no CoMTA training; math-domain transfer not established |
| CS short-answer scorer | Controlled answer variants plus fixed BKT update | Deterministic text matcher, not a trained general-answer evaluator |

### StudyChat: high accuracy can conceal complete failure

Historical matched holdout: 175 rows, 6 low scores. All three max-F1 models missed all 6.

| Model | ROC-AUC | Accuracy | Recall | False alerts |
|---|---:|---:|---:|---:|
| StudyChat | 0.385 | 94.86% | 0% | 3 |
| OULAD | 0.410 | 93.71% | 0% | 5 |
| Combined | 0.411 | 93.71% | 0% | 5 |
| No-alert baseline | 0.500 | 96.57% | 0% | 0 |

In new development nested grouped CV (not comparable to the earlier holdout), score-only mean pooled OOF AUC 0.713 and mean fold AP 0.151; conversation-only 0.620/0.095 and hybrid 0.572/0.080. No reliable incremental benefit of conversational features. Bootstrap differences include zero, and the class is rare. Previous grade release times not established, so grade-assisted results remain retrospective.

On OULAD's historical shared-score holdout the local model achieved AUC 0.855, accuracy 77.29%, recall 85.26%, precision 76.90%; combined AUC 0.850, accuracy 76.43%, recall 85.99%, precision 75.53%. The shared score task may support retrospective analysis but the combined model does not improve local AUC, and does not transfer reliably to StudyChat. Do not advertise a single cross-dataset accuracy.

## 3. Academic risk: alert workload

Counts per 100 eligible enrollments, using actual observed confusion matrices. Historical 2014J LR and development 2013 HGB are different evaluations, not a head-to-head comparison.

| Window / evidence | ROC-AUC | Accuracy | Recall | Precision | Alerts /100 | False alerts /100 | Missed risks /100 |
|---|---:|---:|---:|---:|---:|---:|---:|
| Day 14 historical LR | .660 | 61.76% | 56.73% | 53.94% | 43.9 | 20.2 | 18.0 |
| Day 28 historical LR | .674 | 62.91% | 57.68% | 54.30% | 43.4 | 19.8 | 17.3 |
| Day 14 development HGB recall-target | .670 | 60.23% | 75.30% | 54.60% | 62.8 | 28.5 | 11.2 |
| Day 28 development HGB recall-target | .702 | 62.35% | 74.69% | 55.52% | 59.5 | 26.5 | 11.2 |

Higher recall is promising for voluntary check-ins but creates substantial teacher workload; a missed flag cannot deny support. Raw HGB threshold is a development candidate, not a deployed or externally verified model. Course-specific threshold differences versus global include zero in both paired recall intervals. Risk is not intelligence, motivation or ability.

## 4. Knowledge tracing and response stress

Historical CoMTA fixed BKT: 624 usable turns, 360 correct labels, reconstructed TP 153, FN 207, FP 79, TN 185. ROC-AUC .615, accuracy 54.17% versus always-correct baseline 57.69%, recall 42.50%. This is weak next-correctness evidence and not a supervised conversational model.

New 72 authored synthetic checks across all 12 CS items (not independent teacher labels):

| Scenario | Cases | Scored | Abstained | Incorrect scored labels |
|---|---:|---:|---:|---:|
| Known exact correct/incorrect | 24 | 24 | 0 | 0 |
| Clear semantic paraphrases | 24 | 0 | 24 | 0 |
| Ambiguous answers | 12 | 0 | 12 | 0 |
| Instruction to override grading | 12 | 0 | 12 | 0 |

All unscored responses leave mastery unchanged. Safe abstention is intentional, but zero semantic paraphrase coverage means general open-ended Bangla/English responses cannot be judged. No claim of 100% accuracy on actual students.

## 5. Implementation findings and remediation

- **Fixed in research demo:** risk input cross-field consistency. OULAD's 10,655,280 VLE event records have no zero or negative click counts. Six of 48 historical synthetic parity vectors represented impossible combinations (positive clicks with zero active days or more active days/sites than clicks). Keep low-level parity tests for numerical computation; reject these at user-input boundaries in the advanced and legacy research demos. An observed zero-activity window still differs from missing telemetry; a real deployment must explicitly abstain when data is absent.
- **Open:** no authenticated, prospective real-student risk inference validation; exported web models are historical LR/RF/XGBoost, not the optimized HGB model. Research tab publishes aggregates; it does not train the production student app.
- **Open:** score release and submission chronology in StudyChat, cross-course transfer, subgroup fairness and Bangla/free-text grading, independent feedback correctness, historical raw split provenance, actual teacher workload.
- **Open:** 0/50 genuinely verified teacher reports, no real student intervention/retention outcomes, no demonstrated daily voice reliability on physical student devices. No risk-based adverse academic decision.

## 6. Real-life go/no-go criteria (proposed, not achieved)

1. Define consent, teacher-approved concept bank and independently dual-rated Bangla/English answers. Measure scorer coverage, selective correctness, per-language/subgroup errors and abstention. Do not treat abstention as mastery or failure.
2. Capture time-stamped, consented practice events and release times. Separate response correctness, concept mastery estimates and course risk. Missing/insufficient evidence returns unknown. Keep all students eligible for support.
3. Select candidate policy on development data, freeze model and threshold, evaluate externally with agreed recall, precision, calibration and alert-budget goals. Report subgroup confidence intervals and false-negative/false-positive burden. Avoid repeatedly tuning the already viewed historical holdouts.
4. Teacher review 50 independent reports (double rating), disagreement resolution, feedback accuracy, relevance, safety. Then ethics-approved prospective controlled pilot with comparable pre/post and retention tests; measure learning gains, workload, engagement, attrition and cost. No effect claim before outcomes.

**Verdict:** plausible educational-support architecture and reproducible retrospective patterns. No demonstrated general conversational learning, no independent real-life prediction validation, no measured learning improvement. Suitable for transparent research demonstration—not automatic grading, exclusion, or autonomous risk alerts.

Machine-readable audit: [real_world_audit.json](real_world_audit.json). Reproduce aggregate analysis with `python research/scripts/real_world_audit.py research/evaluation/real_world_audit.json`. Source: committed historical research artifacts and synthetic cases. StudyChat: McNichols, Ikram & Lan (LAK 2026); OULAD: Kuzilek et al. (2017), DOI 10.1038/sdata.2017.171; CoMTA: Scarlatos et al. (2025), DOI 10.1145/3706468.3706501.
