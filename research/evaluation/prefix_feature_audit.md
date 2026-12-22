# Phase 1–2 development checkpoint — 2026-12-22

## Scope and integrity

Both supplied ZIP archives match the existing locked SHA-256 manifest. No additional dataset and no CoMTA training, redistribution, or access. This run preserves the previously reported holdouts; they are **historical**, not untouched independent external data.

StudyChat partition: 88 train, 26 validation, 26 calibration, 35 reserved students. OULAD global student partition: 14,392 / 4,318 / 4,318 / 5,757 (28,785 identities across 32,593 enrolments); no student crosses partitions within either dataset. The previous temporal 2014J evaluation spans all four shared-split partitions (5,349 / 1,601 / 1,589 / 2,131 identities). Thus different historical protocols cannot support a new independent claim. Day-14 versus day-28 eligibility is 27,890 versus 27,322 enrolments, correcting the old fixed day-28 inclusion rule for auditing.

## StudyChat conversation feature engineering

Source attribution: McNichols, Ikram & Lan, *StudyChat*, LAK 2026, [dataset](https://huggingface.co/datasets/wmcnicho/StudyChat), CC BY 4.0.

The anchor is each learner's first recorded prompt tagged with the target assignment (a3–a7); every feature comes from prompts strictly earlier than that timestamp. Features: previous prompt/unique chat/topic counts, UTC active days, recent 7-day activity, time since prior prompt, mean prompt length, question/debug/code indicators, missing history and assignment position. Prompt indicators are heuristic, not correctness. No assistant responses, full-chat counts, LLM labels, future prompts, target grade, or student IDs are predictors. Prior scores are used only for the explicitly retrospective comparison, since grade-release timestamps are not supplied. The anchor is **not verified to precede submission**. The outcome is score <80% on a graded assignment, not final-course failure, mastery, or dropout.

11,836 development turns. Zero duplicate keyed turns. Of the 700 potential development assignment rows, 190 lack a target-topic anchor; 510 remain (317 train, 92 validation, 101 calibration). Their positive class counts are respectively 12, 3, 2. The four ablations use exactly the same 510 eligible rows. No test outcomes generated or consulted for this run; the existing 35-student holdout remains excluded from model fitting and new scoring.

## Observed development results

Fixed logistic regression, fitted only on training learners. Validation is ranking/probability scoring only. Thresholds learned on the calibration subset are reported in-sample as descriptive, not generalization.

| Feature group | Validation ROC-AUC | Average precision |
| --- | ---: | ---: |
| Prevalence baseline | 0.500 | 0.0326 |
| Assignment position only | 0.667 | 0.0684 |
| Timestamped conversation prefix | 0.285 | 0.0291 |
| Previous scores only (retrospective) | 0.706 | 0.1183 |
| Scores + conversation (retrospective) | 0.322 | 0.0307 |

Conversation features did **not** improve validation prediction in this small sample. Calibration has only two positive examples: the recall-target prefix threshold flagged 60/101 rows, including 58 false alerts. It is not fit for operational alerts. These results are exploratory; no new best model, real-world prediction claim, statistical superiority, or final test result is warranted. Do not discard underperforming results or tune on either historical holdout.

## Next gate

1. StudyChat: grouped development cross-validation of a smaller regularized feature set and coverage/error analysis, report uncertainty and positive student counts. Do not use grades or target-topic timestamps as a verified real-time cutoff without grade/submission chronology.
2. OULAD: expand pre-cutoff behavior features and evaluate using student-grouped development only; keep semester/course shift, workload and calibration separate.
3. Shared comparison: only semantically aligned, availability-matched predictors on the same target. Do not merge student identities. Domain-specific conversation and VLE features remain distinct. No new dataset.
4. CoMTA remains internal evaluation only. No production integration or claim of improved knowledge tracing until verified.

Run (paths are supplied local archives, not repository uploads):

```bash
python research/scripts/prefix_feature_audit.py /path/StudyChat.zip /path/OULAD.zip research/evaluation/prefix_feature_audit.json
python -m unittest discover -s research/tests -p test_prefix_feature_audit.py -v
```

Machine-readable aggregate output: [prefix_feature_audit.json](prefix_feature_audit.json). Tests cover temporal leakage, missing history, prohibited fields, and deterministic student partitioning. No row-level data are exported.
