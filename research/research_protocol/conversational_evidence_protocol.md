# Conversational response evidence protocol

Implemented on 2026-12-22: a local, ephemeral controlled practice prototype. 12 authored CS items, six concept categories, explicit answer matches, fixed (unfitted) BKT. Run from research with `python -m src.conversational_kt`; test with `python -m unittest discover -s tests -p test_conversational_kt.py -v`.

Never report synthetic unit-test success as model accuracy. Match complete normalized short answers; unfamiliar, ambiguous or negated inputs are unscored. Known incorrect responses yield practice guidance. No event contains raw student text. Each unique item can contribute one binary observation, and replays cannot update twice. Question-to-concept mapping and answer strings are authored, not teacher-validated. The BKT estimates are illustrative and uncalibrated; this model is not deployed.

## Open-ended student answer validation

Prepare a versioned CS question bank with independently reviewed conceptual rubrics. For each consented response, obtain two independent teacher annotations blinded to machine output: correct, incorrect, partial, or unclear; concept tags and rubric justification. Preserve both annotations and adjudication. Partial/unclear responses must not be coerced into binary evidence unless a pre-specified, validated policy justifies it. Use student-grouped new training/validation/calibration/final holdout partitions; no repeated student across partitions. Assess correctness and abstention separately (coverage and performance on scored examples), bilingual subgroup error, and downstream next-response prediction. Record disagreement and inter-rater agreement. Use only the consented, authorized evidence; keep full answers, pseudonyms and scores out of public GitHub. Use the blank annotation template only in approved private storage.

StudyChat intent labels do not establish answer correctness. Its grades are assignment-level. OULAD records activity/assessment, and CoMTA remains internal evaluation-only. No new training or validated semantic scoring has been completed here.
