# Development-only probability calibration and threshold comparison

The original shared assessment holdout has already been evaluated. No new predictions or metric calculations on it are made here. Extract the frozen shared assessment schema and discard holdout rows before all model fitting and cross-fitting. For the early final-outcome risk model, restrict to 2013B/J OULAD and exclude every student in 2014J; no 2014 outcomes are used. Each day has its own cutoff-specific eligible cohort. Previous historical benchmarks have used these development cohorts, so all estimates are exploratory.

Within each population, stratify student groups by whether any outcome is positive. Use five outer student-disjoint folds. Within each outer training fold, stratify groups into 60% base fit, 20% probability calibration, 20% threshold selection. No outer test student belongs to any of those three segments. Preserve the previously selected shared-model configurations; add a pre-defined class-balanced StudyChat LR sensitivity model. Compare LR and HGB (7 leaves) for day 14 and 28 of OULAD risk. Compare raw probabilities, sigmoid on logits (non-decreasing, falling back to empirical prevalence if negative slope) and bounded isotonic regression. For cross-source shared predictions, calibrators and threshold choices are fitted on the target-domain development subset, independently of outer test rows; these are target-adapted comparisons, not zero-shot transfer.

Freeze each fold's fitted model and calibrator before selection of a 0.5, maximum-F1 or precision-maximizing recall-at-least-75% threshold using a separate threshold subset. Pool out-of-fold probabilities and fold-specific decisions; report AUC/AP, Brier, log loss, 10-bin ECE and reliability bins, and threshold metrics. The 75% constraint applies to threshold selection, not guaranteed on outer predictions. Pooled AUC may change due to between-fold probability scaling. No confidence intervals calculated for this exploratory stage. Original shared holdout results remain authoritative. Preserve new external data for final testing after a policy is frozen; do not retune using previously reported holdouts.

Reproduce from research/ (Python 3.12.16, numpy 2.3.5, pandas 2.2.3, sklearn 1.8.0):
```
python scripts/calibration_experiment.py /private/StudyChat.zip /private/oulad.zip evaluation/calibration_results.json
python scripts/temporal_calibration.py /private/oulad.zip evaluation/temporal_calibration_results.json
python -m unittest discover -s tests -p test_calibration_experiment.py -v
```
Local runs used OPENBLAS_NUM_THREADS=2 OMP_NUM_THREADS=2. No learner records, identities or predictions saved. Calibration does not validate mastery, automate grades or establish learning impact.
