# StudyChat nested grouped feature-selection checkpoint — 2026-12-22

## Objective and design

Test whether regularization and simpler conversation feature groups recover the poor result in the initial prefix ablation. This is a **development-only, retrospective** task predicting assignment score below 80%, not correctness/mastery, final course failure or dropout.

The locked archive SHA-256 matches the preceding experiment. Only the original training and validation partitions (88 + 26 eligible identities) are admitted to feature construction and modeling. The original calibration (26) and historical holdout (35) are excluded from this run; no thresholds, final predictions, or model promotion. The available timestamp-anchor subset contains 409 rows from 109 students, with 15 positive rows from 14 students (3.67% positive rows). Students missing eligible assignment anchors are excluded, as in the earlier study.

- Three repeated nested CV runs (seeds 42, 43, 44), each using three outer student-disjoint folds and two inner student-disjoint folds. Groups are stratified by whether the learner has any low-score assignment. Every student is scored once per outer repeat. All scaling and logistic fitting occur inside each respective training fold.
- Inner selection uses mean fold average precision (AP), among four regularization values (C = 0.01, 0.1, 1, 10). The three conversation alternatives are engagement-only, prompt-style-only, and the full prefix. Hybrid adds prior score history to those three choices. Assignment position and score-only logistic baselines undergo identical regularization selection. The previous-score heuristic and fold-training prevalence are non-fitted baselines.
- Report outer fold mean AP, pooled out-of-fold (OOF) ROC-AUC/AP, and Brier score; report repeated seeds individually. Pooled scores can differ from mean fold performance because probabilities and prevalence vary across folds. Previous-score heuristic probabilities are uncalibrated, and pooled fold-prevalence ranking is not a meaningful fixed chance baseline; the fold mean AP is the relevant prevalence comparison.
- Primary seed 42 paired student-cluster bootstrap: 1,000 resamples of fixed OOF predictions (not full refitting). These intervals do not capture full training/tuning variability and are exploratory.

## Observed results

All numbers below are arithmetic means over three repeats, not measurements on a fresh test set.

| Model / input | Mean outer-fold AP | Mean pooled OOF ROC-AUC | Mean pooled OOF AP |
| --- | ---: | ---: | ---: |
| Training prevalence | 0.0367 | 0.4679 | 0.0343 |
| Previous-score heuristic (1 - latest score) | 0.0914 | 0.5948 | 0.0621 |
| Assignment position LR | 0.0888 | 0.6373 | 0.0677 |
| Score-only LR | **0.1509** | **0.7131** | **0.1058** |
| Conversation prefix LR | 0.0951 | 0.6204 | 0.0628 |
| Score + conversation LR | 0.0803 | 0.5719 | 0.0583 |

Results per repeat (pooled OOF AUC/AP):

| Model | Seed 42 | Seed 43 | Seed 44 |
| --- | ---: | ---: | ---: |
| Position | 0.620 / 0.075 | 0.649 / 0.063 | 0.643 / 0.066 |
| Score-only | 0.634 / 0.066 | 0.764 / 0.133 | 0.742 / 0.117 |
| Prefix-only | 0.667 / 0.069 | 0.576 / 0.057 | 0.618 / 0.063 |
| Hybrid | 0.510 / 0.042 | 0.611 / 0.068 | 0.594 / 0.065 |

Primary-repeat paired bootstrap 95% intervals: prefix-minus-position AP [-0.0563, 0.0337], hybrid-minus-score AP [-0.0814, 0.0063]. Both include zero. No robust incremental predictive benefit from the tested conversation features; the retrospective score-only family has the highest mean AP. Strong regularization (C=0.01) was selected for 5 of 9 prefix-only outer fits (see the exact selections in the JSON); the selected feature group varies. No winner is promoted based on these exploratory comparisons. Direct numerical improvement over the previous single validation AUC is not a like-for-like comparison.

## Limitations and decision

The target is rare. OOF predictions are not independent across repeated seeds, and bootstrap uncertainty is conditional on fixed predictions. Prior scores lack release timestamps, so score-based results are retrospective and not evidence of real-time risk detection. The first prompt for the target topic may occur after the assessment was submitted. Heuristic prompt features are behavioral proxies, not measured mastery, and no conversational correctness annotation was added. Keep conversation evidence research separate from grade prediction.

**Next gate:** OULAD development-only time-window behavioral feature engineering (including recency, activity trend, inactivity, and engagement recency), cohort eligibility per day 14/28, evaluation of performance and alert burden. Shared model work will retain comparable endpoints and features; no merging of identities or new datasets. CoMTA remains evaluation-only. A true independent evaluation and local teacher/student validation remain pending.

Reproduce:

```bash
OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 python research/scripts/studychat_grouped_cv.py /path/StudyChat.zip research/evaluation/studychat_grouped_cv.json
python -m unittest discover -s research/tests -p test_studychat_grouped_cv.py -v
python -m unittest discover -s research/tests -p test_prefix_feature_audit.py -v
```

[Aggregate complete results](studychat_grouped_cv.json), no learner rows or identity records. StudyChat attribution: McNichols, Ikram & Lan, *StudyChat*, LAK 2026, CC BY 4.0, [source](https://huggingface.co/datasets/wmcnicho/StudyChat).
