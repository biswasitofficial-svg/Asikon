# Early Academic Risk Prediction and Personalized Proactive Feedback through Conversational Knowledge Tracing: A Responsible AI Framework for Higher Education

Md Asikur Rahaman and Sanjida Akther

Supervisor: Ikbal Ahmed · Thesis draft

## Abstract

This study evaluates a fixed knowledge-tracing baseline and independently trained risk classifiers for proactive academic support and demonstrates their outputs in a research prototype.

The CoMTA experiment evaluated 624 annotated turns. The OULAD experiment used a common cohort of 27,322 enrollments and compared the first 14 and 28 course days.

Fixed BKT achieved a CoMTA ROC-AUC of 0.615. The strongest OULAD ROC-AUC was 0.684, obtained by Random Forest at day 28.

A subsequent shared assessment-score study compares StudyChat-only, OULAD-only and equal-domain pooled training on separate student-disjoint historical holdouts. The local OULAD model achieves ROC-AUC 0.855; pooled training does not improve ROC-AUC on OULAD and all three models miss all six low-score StudyChat cases at their primary thresholds. These results concern observed assignment-score prediction and do not establish live bilingual knowledge tracing or learning improvement.

Keywords: academic risk prediction, knowledge tracing, proactive feedback, learning analytics, responsible AI, higher education.

## Acknowledgement

[NEEDS AUTHOR INPUT]

## Contents

1. Introduction • 2. Literature Review • 3. Research Methodology • 4. System Design and Implementation • 5. Results and Discussion • 6. Conclusion and Future Work

Figures: system architecture, prototype, ROC curves, precision-recall curves, and OULAD confusion matrices. Tables: CoMTA and OULAD model comparisons.

## 1. Introduction

Early warning systems use course activity to flag academic risk. Concept-level tutoring evidence can inform a different decision, namely which skills to revisit.

RQ1 evaluates next-turn correctness prediction from concept annotations. RQ2 compares the 14-day and 28-day OULAD windows. RQ3 concerns the quality and usefulness of targeted feedback. RQ4 tests generalization of aligned assessment features across StudyChat and OULAD.

The contribution is two reproducible experiments and an interface demonstrating how their separate outputs could inform follow-up.

## 2. Literature Review

Bayesian Knowledge Tracing models latent mastery and updates it after each observation [3]. DKT uses a recurrent representation of interaction history [4]. AKT uses attention informed by context and temporal distance [5].

Scarlatos et al. evaluate conversational knowledge tracing on tutor–student dialogues using annotated concepts and response correctness [1]. OULAD provides activity and assessment evidence for enrollment-level prediction [2]. XGBoost provides a boosted tree baseline [6].

The research prototype adds a daily follow-up workflow and a teacher rubric for reviewing generated practice recommendations. Those evaluations require different evidence from model discrimination.

## 3. Research Methodology

CoMTA starts with 153 dialogues. The parser retains 151 dialogues containing 624 eligible turns spanning 164 concepts. It excludes 285 turns without a usable correctness label or concept annotation.

Five folds organize scoring by dialogue. The folds do not fit or select parameters. At each held-out turn, the model receives the current concept tags and prior labeled turns, predicts correctness, and only then observes the current correctness label. Knowledge component tags come from existing annotations. This experiment does not validate automatic real-time annotation.

The CoMTA license permits internal non-commercial evaluation and prohibits model training. This run uses pre-specified BKT parameters (prior 0.30, learning 0.10, guess 0.20, slip 0.10) with a separate mastery state per concept. It averages multi-concept response probabilities. DKT and compact attention training code require a separately authorized dataset. Full AKT and LLMKT were not evaluated.

OULAD includes 27,322 common-cohort enrollments from 24,660 students. The cohort registered by course start and remained eligible through the start of day 28. The student-group split yields 21,865 training and 5,457 test enrollments.

Track B uses exclusive cutoffs [0,14) and [0,28). Its features are clicks, active days, distinct sites, number of unbanked assessments submitted, and last submission day. Grade release timestamps are unavailable, so scores are omitted. Final outcomes define the binary target only. Models use fixed settings, a fixed split seed, and a 0.5 reporting threshold.

Metrics quantify ranking, classification at the chosen threshold, and probability error. Precision-recall AUC is reported as average precision. The original common-cohort run did not calculate confidence intervals. The later shared-feature experiment reports student-cluster bootstrap intervals. Fairness subgroup validation remains pending.

## 4. System Design and Implementation

The public datasets describe separate populations. The Streamlit prototype keeps each output's provenance and labels the combined example as synthetic.

The daily text simulation asks a follow-up question, carries forward incorrect concepts, and removes a concept after a correct response. Its two demonstration topics use curated practice references and deterministic feedback.

A local SQLite log records teacher rubric submissions. It is intended for an isolated research demo using synthetic profiles and reviewer aliases. A study involving identifiable records would require consent, access controls, and a retention policy.

![Architecture](../figures/architecture.png)

![Dashboard](../figures/dashboard.png)

![Check In](../figures/check_in.png)

## 5. Results and Discussion

Tables report pooled out-of-fold CoMTA and fixed held-out OULAD estimates. These are predictive accuracy results on benchmark data.

The fixed CoMTA BKT baseline achieved ROC-AUC 0.615. The small corpus, sparse concepts, and annotation process limit interpretation.

The strongest OULAD ROC-AUC was 0.684 for Random Forest at day 28. Every classifier improved in ROC-AUC with the longer window. The condition of enrollment through the second cutoff limits generalization to students who withdraw earlier.

Teacher validation is pending. There are no completed teacher audits or observed learning gains to report.

### CoMTA

| model | n | roc_auc | f1 | brier |
| --- | --- | --- | --- | --- |
| BKT fixed | 624 | 0.615 | 0.517 | 0.250 |

### OULAD

| model | window | n | roc_auc | f1 | brier |
| --- | --- | --- | --- | --- | --- |
| Logistic Regression | 14 | 5457 | 0.655 | 0.531 | 0.230 |
| Random Forest | 14 | 5457 | 0.647 | 0.515 | 0.232 |
| XGBoost | 14 | 5457 | 0.643 | 0.512 | 0.233 |
| Logistic Regression | 28 | 5457 | 0.672 | 0.568 | 0.226 |
| Random Forest | 28 | 5457 | 0.684 | 0.548 | 0.221 |
| XGBoost | 28 | 5457 | 0.678 | 0.548 | 0.224 |

![Kt Roc](../figures/kt_roc.png)

![Kt Pr](../figures/kt_pr.png)

![Risk Roc](../figures/risk_roc.png)

![Risk Pr](../figures/risk_pr.png)

![Risk Confusion](../figures/risk_confusion.png)

### Shared assessment-score experiment (StudyChat, OULAD and pooled training)

Research question RQ4 asks whether a common feature representation improves prediction across distinct educational settings. StudyChat v1.1 records student–AI interactions during a university-level artificial-intelligence course [7]. The archive contains 16,851 interactions, 203 dialogue users and 181 consented score records. Matching by semester and pseudonymous ID yields 175 students. OULAD is a separate cohort; identifiers are not linked across datasets.

The common endpoint is the next observed non-exam assignment score below 80% of maximum. This is an exploratory support flag, distinct from terminal failure/withdrawal and from concept-level correctness. We use the previous two normalized scores, their mean and difference, and the assignment position divided by seven. The first two assignments establish history. StudyChat uses the documented assignment order. OULAD uses eligible scheduled assessments, excluding missing/tied schedules, banked attempts, and records where earlier submissions do not precede the target submission. All extra credit is clipped at 100% for this experiment. Neither dataset establishes the exact time grades were released; real-time deployment and performance on students with missing assignments cannot be inferred. Chat intent, future conversation totals, exam aggregates and final outcomes are excluded from the shared features.

Student-level partitions use deterministic SHA-256 ordering. The StudyChat partition retains the established 88/26/26/35 people. OULAD's eligible students after filtering number 4,530/1,335/1,346/1,798; more than one course enrollment or prediction per person may remain, but a person is in one partition only. For each training source, compare three logistic regression and two histogram gradient boosting configurations using validation ROC-AUC. The pooled training uses equal dataset weights. Thresholds are selected on a separate calibration partition, with maximum F1 as the primary policy and a minimum-75%-validation-recall policy as a sensitivity analysis. This partition selects thresholds without fitting a probability calibrator. The selections and thresholds are frozen before the historical holdout run. The held-out StudyChat labels have not been used for model training or selection; pre-existing dataset aggregate inspection and previous OULAD analyses mean these are historical held-out results, not a newly collected external test.

| Dataset | Train rows | Validation rows | Threshold rows | Holdout rows | Holdout low-score labels |
| --- | ---: | ---: | ---: | ---: | ---: |
| StudyChat | 440 | 130 | 130 | 175 | 6 |
| OULAD | 14871 | 4440 | 4324 | 6064 | 3413 |

The best validation configuration is LR (C=10) for StudyChat, HGB (7 leaves) for OULAD, and HGB (15 leaves) for combined training. Full configuration scores, thresholds and split counts are retained in [development manifest](../evaluation/shared_development.json). Aggregate outcome evidence is in [shared results](../evaluation/shared_results.json); the [protocol](../research_protocol/shared_assessment_protocol.md) specifies the endpoint and comparison rules.

| Training source | Held-out dataset | Accuracy | ROC-AUC | Precision | Recall | F1 | AP | Brier |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| StudyChat | OULAD | 0.661 | 0.717 | 0.692 | 0.716 | 0.704 | 0.763 | 0.360 |
| StudyChat | StudyChat | 0.949 | 0.385 | 0.000 | 0.000 | 0.000 | 0.031 | 0.035 |
| OULAD | OULAD | 0.773 | 0.855 | 0.769 | 0.853 | 0.809 | 0.881 | 0.154 |
| OULAD | StudyChat | 0.937 | 0.410 | 0.000 | 0.000 | 0.000 | 0.032 | 0.057 |
| Combined | OULAD | 0.764 | 0.850 | 0.755 | 0.860 | 0.804 | 0.879 | 0.157 |
| Combined | StudyChat | 0.937 | 0.411 | 0.000 | 0.000 | 0.000 | 0.033 | 0.042 |

Results use the frozen maximum-F1 threshold. The local OULAD model achieves ROC-AUC 0.855 (student-cluster bootstrap 95% CI 0.842–0.866), 0.853 recall and 0.809 F1. It exceeds the previous-score baseline ROC-AUC 0.828. The combined model achieves OULAD ROC-AUC 0.850 (0.838–0.861); the paired bootstrap interval for combined minus OULAD-only AUC is −0.0071 to −0.0021, providing no benefit in discrimination in this comparison. Combined recall is 0.860 with 951 false alerts and 478 missed cases, compared with 874 false alerts and 503 missed cases for OULAD-only. All intervals condition on frozen models and group resampling by student, so they do not quantify uncertainty across potential training populations.

StudyChat has only six low-score examples among 175 test rows. A constant training-prevalence baseline predicts no low-score cases and achieves 96.6% accuracy with zero recall. At the primary threshold all three fitted models miss all six cases. The StudyChat-only AUC is 0.385 (0.150–0.658), and the combined AUC is 0.411 (0.208–0.657). The intervals are wide, and the paired delta interval (−0.209 to 0.369) does not establish a benefit. A degenerate recall interval is not assurance of population recall. At the recall-targeting threshold, StudyChat-only catches two of six with 100 false alerts, while OULAD-only and pooled models catch none. These negative results establish important domain mismatch and severe label imbalance. No model should be selected solely by accuracy or deployed as a validated risk detector for local university students on this evidence. No post-holdout tuning was performed.

The fourth planned comparison is the existing fixed BKT evaluation on CoMTA (624 annotated turns, 0.542 accuracy, 0.615 ROC-AUC, 0.425 recall, 0.517 F1). It is a different prediction endpoint and therefore appears separately, rather than being ranked using the assignment-risk outcomes. CoMTA is licensed for internal evaluation; no training or new CoMTA run was performed in this experiment.

### Development-only calibration study

A separate exploratory five-fold grouped cross-fitting experiment excludes the previously used shared holdouts and all 2014 outcomes for the original early risk model. Within each outer training fold, model fitting, calibration and threshold selection use mutually exclusive student groups. Sigmoid and isotonic probability calibration are compared with raw probabilities. Cross-source shared experiments have target-domain development calibration and are not zero-shot transfer. The prior shared winner configurations are reused; no new independent test is claimed.

For predicting eventual failure or withdrawal, HGB raw day-14 and day-28 development AUCs are 0.670 and 0.702, and Brier errors are 0.227 and 0.216. At a fixed 0.50 threshold recall is 0.510 and 0.504. A threshold selected to target 75% recall increases pooled recall to 0.753 and 0.747 respectively, with precision 0.546 and 0.555. Isotonic calibration with the separate recall-target policy increases recall to 0.816 and 0.811 but reduces precision and increases false alerts. Day-14 eligible enrollments number 11,112 and day-28 10,848; comparing cutoffs does not isolate the causal effect of longer observation. StudyChat shared-score development has 32 low-score events among 700 rows, and even the higher-recall combined policy suffers low precision (0.064 uncalibrated). Thus the full pipeline needs new external student data and an explicit acceptable alert workload. Detailed [calibration results](../evaluation/calibration_summary.md) preserve all positive and negative findings. Four calibration-specific regression tests passed. Calibration of true concept mastery remains unvalidated.

### Controlled conversational evidence prototype

The CS short-answer prototype contains 12 authored questions across Stack, Queue, Python integer operations, OOP concepts, SQL retrieval and Database keys. It accepts explicitly authored English and selected Bangla variants. The score is a three-way verdict: correct, known incorrect, or unscored. Unsupported responses do not change the knowledge state. Each item can supply at most one scored observation in a session; repeated attempt IDs replay the recorded result. No raw answer is retained by the state engine. The implementation uses the same fixed BKT parameters as the historical baseline, predicts correctness before ingesting the response and updates only the associated concept. The prototype provides a reference explanation and a distinct follow-up item where available.

In a deterministic synthetic input sequence, Stack mastery changes from the illustrative prior 0.30 to 0.693 after one correct answer and 0.919 after a second. Queue changes from 0.30 to 0.146 after a known incorrect answer and 0.491 after a correct follow-up. Eight automated tests pass, including parity with the repository's prior BKT trace, abstention, bilingual normalization, repeat prevention, and concept isolation. These numbers are fixed-model estimates on authored inputs, not accuracy, calibrated mastery, or evidence of student learning. The questions are deliberately restricted to short answers. Open-ended semantic evaluation requires independently annotated student responses and validation; neither StudyChat dialogue-act labels nor aggregate scores constitute those labels. The command-line prototype is separate from the production web app.

### Deployment and prospective validation protocol

ASIKON's intended system should evaluate a learner's response against a concept-specific reference and rubric, then update the learner's mastery history using verified correctness evidence. An early risk model should use time-stamped historical evidence actually available when a prediction is made. It should return a support invitation and an explanation of available evidence; no prediction should determine grading, restrict access, or substitute for teacher review. For missing evidence, report insufficient information. StudyChat's intent labels are not correctness labels and the shared score benchmark does not validate this response-evaluation interface. A future prospective data collection should obtain consent, preserve the order of questions and feedback, record when scores become available, and store teacher ratings independently of predicted outputs. Before fitting any additional model, preregister the target, exclusion rules, threshold policy and new student-level holdout. Compare against simple historical baselines, quantify calibration and error burden, and validate English/Bangla and course-domain differences. The previously evaluated holdouts cannot be reused as untouched tests after optimization.

The planned controlled study uses equivalent course materials and comparable practice time, with optional personalized follow-up compared with standard feedback. Define the smallest meaningful difference and calculate sample size before recruitment. Obtain ethics and institutional approval; preserve consent and withdrawal records and restrict access. The primary outcome is the post-test group difference adjusted for baseline; include a later retention test and reports of missed cases, unwanted alerts, student engagement and teacher workload. Fifty feedback reports should receive two independent qualified teacher ratings with retained disagreements and an inter-rater reliability analysis. There are no verified teacher evaluations or learning-gain observations yet.

## 6. Conclusion and Future Work

The experiments establish benchmark performance for concept-aware next-response prediction and early academic risk classification. The prototype demonstrates a repeatable daily workflow. The additional comparative experiment shows limitations of transferring assessment features across settings, including a highly imbalanced StudyChat holdout. Further progress requires new time-stamped and concept-annotated educational evidence.

Next research steps include authentic teacher rubric evaluation, estimating uncertainty and subgroup performance, evaluating a full AKT implementation and LLMKT, and testing integration with consented matched records. Real scheduled calls and learning-outcomes evaluation require a separate deployment study.

## References

Scarlatos, Baker, and Lan (2025). Exploring Knowledge Tracing in Tutor-Student Dialogues Using LLMs. https://doi.org/10.1145/3706468.3706501

Kuzilek, Hlosta, and Zdrahal (2017). Open University Learning Analytics Dataset. https://doi.org/10.1038/sdata.2017.171

Corbett and Anderson (1994). Knowledge tracing: Modeling the acquisition of procedural knowledge. https://doi.org/10.1007/BF01099821

Piech et al. (2015). Deep Knowledge Tracing. https://arxiv.org/abs/1506.05908

Ghosh, Heffernan, and Lan (2020). Context-Aware Attentive Knowledge Tracing. https://doi.org/10.1145/3394486.3403282

Chen and Guestrin (2016). XGBoost: A Scalable Tree Boosting System. https://doi.org/10.1145/2939672.2939785

McNichols, Ikram, and Lan (2026). The StudyChat Dataset: Analyzing Student Dialogues With ChatGPT in an Artificial Intelligence Course. LAK 2026, 53–63. https://arxiv.org/abs/2503.07928v4

## Appendix · Reproduction

See ../README.md for setup and run commands. Evaluation manifests record dataset provenance and sample counts. Prediction files, split manifests, figures and model files document the completed runs.

[NEEDS AUTHOR INPUT] Confirm university thesis template, author identifiers, ethics statement, and acknowledgement wording.
