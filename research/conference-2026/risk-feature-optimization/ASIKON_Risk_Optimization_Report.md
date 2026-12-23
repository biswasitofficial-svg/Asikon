# ASIKON: OULAD Early Academic Risk — exploratory feature optimization

Endpoint: final Fail or Withdrawn among learners still enrolled at each cutoff. Only prior activity, submission metadata and pre-course registration/credits/prior-attempt information are predictors; grades excluded because release timestamps are unavailable. The 46 features include 5 previous features, activity patterns, resource interactions, deadlines and submission behavior. No demographics or identifiers as predictors. Student-wise 60/20/20 split; three-fold stratified-group CV on training students selects by average precision; validation alone sets thresholds; final historical holdout reused (not independent). Same cutoff-specific cohort within each baseline/optimized comparison. The two cutoffs have different eligible cohorts.

| Day | Model | AUC | AP | Accuracy | Recall | Precision | False alerts | Brier |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| 14 | baseline_HGB | 0.6668 | 0.5928 | 0.6311 | 0.4924 | 0.5915 | 826 | 0.2255 |
| 14 | feature_only_HGB | 0.6958 | 0.6288 | 0.6562 | 0.5278 | 0.6241 | 772 | 0.2178 |
| 14 | ensemble | 0.7019 | 0.6329 | 0.6562 | 0.5331 | 0.6226 | 785 | 0.2161 |
| 28 | baseline_HGB | 0.6969 | 0.6294 | 0.6476 | 0.4867 | 0.6064 | 736 | 0.2158 |
| 28 | feature_only_HGB | 0.7432 | 0.7017 | 0.6931 | 0.5343 | 0.6755 | 598 | 0.1991 |
| 28 | ensemble | 0.7472 | 0.7076 | 0.6954 | 0.5373 | 0.6790 | 592 | 0.1977 |

Threshold = 0.5 for this table; other thresholds are selected on validation only and reported in JSON.

Day 14: 5582 test registrations; 5002 students. Winner ensemble: XGB_3, XGB_5, LGBM_15.
Paired student-cluster bootstrap (1,000 resamples), delta AUC +3.51 pp, 95% CI [+2.66, +4.42]; delta AP 95% CI [+3.00, +5.22] pp. These are exploratory within-dataset estimates, not independent publication confirmation.

Day 28: 5483 test registrations; 4927 students. Winner ensemble: XGB_5, LGBM_15, LGBM_31.
Paired student-cluster bootstrap (1,000 resamples), delta AUC +5.03 pp, 95% CI [+4.11, +5.96]; delta AP 95% CI [+6.59, +9.02] pp. These are exploratory within-dataset estimates, not independent publication confirmation.

## Limits
The previous historical test had already been examined in earlier research rounds; later optimisation comparisons are exploratory. No causal claim, no university pilot or external validation. StudyChat and CoMTA were not changed in this optimisation. Earlier StudyChat low-score experiments had many false alerts and are supplementary, not headline results. The current presentation graph reports OULAD-only risk and assessment results plus exploratory OULAD-to-CoMTA transfer. CoMTA evaluation only.

## Reproduction
Use Python, pandas, NumPy, scipy, scikit-learn, matplotlib, xgboost, lightgbm, narwhals. Place the original OULAD archive at the documented relative location; run risk_optimize.py, with dependency versions matching the environment where possible. Run test_cutoff.py to test the cutoff filters. Data archive is not bundled. The result JSON preserves per-model validation, historical holdout and thresholds.
