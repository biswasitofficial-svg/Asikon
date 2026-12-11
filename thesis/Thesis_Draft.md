# Early Academic Risk Prediction and Personalized Proactive Feedback through Conversational Knowledge Tracing: A Responsible AI Framework for Higher Education

Md Asikur Rahaman and Sanjida Akther

Supervisor: Ikbal Ahmed · Thesis draft

## Abstract

This study evaluates a fixed knowledge-tracing baseline and independently trained risk classifiers for proactive academic support and demonstrates their outputs in a research prototype.

The CoMTA experiment evaluated 624 annotated turns. The OULAD experiment used a common cohort of 27,322 enrollments and compared the first 14 and 28 course days.

Fixed BKT achieved a CoMTA ROC-AUC of 0.615. The strongest OULAD ROC-AUC was 0.684, obtained by Random Forest at day 28.

Keywords: academic risk prediction, knowledge tracing, proactive feedback, learning analytics, responsible AI, higher education.

## Acknowledgement

[NEEDS AUTHOR INPUT]

## Contents

1. Introduction • 2. Literature Review • 3. Research Methodology • 4. System Design and Implementation • 5. Results and Discussion • 6. Conclusion and Future Work

Figures: system architecture, prototype, ROC curves, precision-recall curves, and OULAD confusion matrices. Tables: CoMTA and OULAD model comparisons.

## 1. Introduction

Early warning systems use course activity to flag academic risk. Concept-level tutoring evidence can inform a different decision, namely which skills to revisit.

RQ1 evaluates next-turn correctness prediction from concept annotations. RQ2 compares the 14-day and 28-day OULAD windows. RQ3 concerns the quality and usefulness of targeted feedback.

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

Metrics quantify ranking, classification at the chosen threshold, and probability error. Precision-recall AUC is reported as average precision. No confidence intervals or fairness subgroup estimates were calculated for this draft.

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

## 6. Conclusion and Future Work

The experiments establish benchmark performance for concept-aware next-response prediction and early academic risk classification. The prototype demonstrates a repeatable daily workflow.

Next research steps are four pre-registered, ethics-gated studies described in [STUDY_PROTOCOL.md](../research_protocol/STUDY_PROTOCOL.md): (a) external validation of the frozen OULAD day-28 Logistic Regression against consenting Asikon students' end-of-semester outcomes, reporting ROC-AUC, calibration, recall and adequately sized consented subgroup results; (b) fixed BKT versus the Laplace-smoothed running correct-rate baseline for next-answer correctness, with dialogue/user-clustered bootstrap confidence intervals; (c) blinded paired teacher ratings of two free LLMs using the existing five-criterion rubric, targeting at least 50 paired reviews and reporting inter-rater agreement; and (d) a support-offer pilot measuring return within seven days and check-in completion only. Study (d) does not measure learning gains. The OULAD model was trained on UK distance-learning data and is not validated for Asikon users; students must never see a risk label or score. Each study requires institutional ethics approval and explicit consent before real student data are collected.

## References

Scarlatos, Baker, and Lan (2025). Exploring Knowledge Tracing in Tutor-Student Dialogues Using LLMs. https://doi.org/10.1145/3706468.3706501

Kuzilek, Hlosta, and Zdrahal (2017). Open University Learning Analytics Dataset. https://doi.org/10.1038/sdata.2017.171

Corbett and Anderson (1994). Knowledge tracing: Modeling the acquisition of procedural knowledge. https://doi.org/10.1007/BF01099821

Piech et al. (2015). Deep Knowledge Tracing. https://arxiv.org/abs/1506.05908

Ghosh, Heffernan, and Lan (2020). Context-Aware Attentive Knowledge Tracing. https://doi.org/10.1145/3394486.3403282

Chen and Guestrin (2016). XGBoost: A Scalable Tree Boosting System. https://doi.org/10.1145/2939672.2939785

## Appendix · Reproduction

See README.md for setup and run commands. Evaluation manifests record dataset provenance and sample counts. Prediction files, split manifests, figures and model files document the completed runs.

[NEEDS AUTHOR INPUT] Confirm university thesis template, author identifiers, ethics statement, and acknowledgement wording.
