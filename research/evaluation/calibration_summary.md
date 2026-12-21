# Calibration results — 2026-12-22

## Original early academic risk (Fail/Withdrawn)
2013 development-only out-of-fold assessment. Day 14: 11,112 enrollments (10,992 students), 5,061 positives. Day 28: 10,848 enrollments (10,736 students), 4,797 positives. Cohorts differ.

| HGB policy | ROC-AUC | Brier | Recall | Precision | F1 | Missed | False alerts |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Day 14 raw 0.5 | .670 | .22665 | .510 | .615 | .557 | 2482 | 1614 |
| Day 14 raw recall-target | .670 | .22665 | .753 | .546 | .633 | 1250 | 3169 |
| Day 14 isotonic recall-target | .668 | .22692 | .816 | .522 | .637 | 929 | 3780 |
| Day 28 raw 0.5 | .702 | .21583 | .504 | .635 | .562 | 2379 | 1388 |
| Day 28 raw recall-target | .702 | .21583 | .747 | .555 | .637 | 1214 | 2870 |
| Day 28 isotonic recall-target | .697 | .21774 | .811 | .533 | .643 | 909 | 3403 |

Raw HGB already exhibits low 10-bin pooled ECE (0.0099/0.0098 at days 14/28). Sigmoid provides negligible calibration difference; isotonic increases Brier error for HGB despite increasing recall at the selected policy. Isotonic reduces LR ECE (0.0324 to 0.0162 and 0.0376 to 0.0164), but its AUC also falls. For the next independent test, raw HGB with recall-target threshold selection is a parsimonious candidate, and isotonic is a sensitivity comparison. Do not deploy until external confirmation and workload review. At day 28 the raw candidate narrowly misses 75% recall in development; isotonic reaches 81.1% with 533 additional false alerts relative to raw recall-target.

## Shared next-assignment low-score proxy
Development only: 140 StudyChat students, 700 observed labels (32 low scores); 7,211 OULAD students, 23,635 rows (13,480 low scores).
| Model evaluated on StudyChat development | Raw Brier | Sigmoid Brier | Isotonic Brier | Raw recall-target recall | Raw recall-target precision |
| --- | ---: | ---: | ---: | ---: | ---: |
| StudyChat | .0424 | .0438 | .0471 | .656 | .074 |
| OULAD | .0672 | .0447 | .0443 | .688 | .060 |
| Combined | .0562 | .0445 | .0481 | .781 | .064 |
| StudyChat-balanced | .1999 | .0440 | .0460 | .719 | .073 |

Target-domain adaptation reduces pooled probability error for the transferred models, but StudyChat precision remains very low. Combined raw recall-target detects 25/32 with 368 false alerts. Combined isotonic detects 28/32 with 479 false alerts. This is not an acceptable production alert policy, and class balancing alone does not solve the imbalance. Shared-score risk and final-outcome risk remain distinct. No new untouched test, CoMTA training, genuine teacher review, or actual student impact measurement occurred.

## Reproduction
See [protocol](../research_protocol/calibration_protocol.md), [shared results](calibration_results.json), [temporal results](temporal_calibration_results.json), and the two scripts. Four synthetic regression tests passed.
