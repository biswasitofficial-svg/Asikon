# Paper and thesis readiness — NOT submission-ready

Audit date: 2026-12-08. The repository contains draft Markdown/DOCX/PDF and slides. Creating these files does not complete research validation.

## Existing evidence
- [x] OULAD LR, RF and XGBoost aggregate results at day 14 and 28, with run manifests.
- [x] CoMTA fixed-parameter BKT evaluation and provenance; fitted=false.
- [x] Separate populations and the prohibition on linking CoMTA/OULAD identities are documented.
- [x] Existing model-export parity tests passed after this product update.

## Required before submission
- [ ] Confirm the target venue/university template, approved title, author identifiers and supervisor requirements.
- [ ] Expand the brief existing draft to the required methodology, related work, error analysis and discussion depth.
- [ ] Verify every citation against the primary publication and every chart/number against the exact experiment artifacts.
- [ ] Document label definitions, cutoffs, group separation, exclusion rules and reproducible environment.
- [ ] Resolve permission for any CoMTA training/production use. The supplied license permits internal non-commercial evaluation and prohibits training, redistribution and production use.
- [ ] Complete approved advanced-model experiments if required; otherwise explicitly narrow claims and report pending DKT/full AKT/LLMKT work.
- [ ] Obtain institution-approved consent, recruitment, provider-disclosure, access, retention and withdrawal procedures before real study enrollment.
- [ ] Collect actual, independently verified teacher reviews using teacher_review_protocol.md. Application reviews are not automatically research-audited records.
- [ ] Complete a suitable prospective study before claiming usability, reliable daily delivery or learning improvement.
- [ ] Reconcile the current web/Android implementation with the older separate pilot architecture in the report.
- [ ] Fill author placeholders and acknowledgement; update editable documents, exports and slides consistently.
- [ ] Obtain supervisor approval of the final manuscript.

No new model training, benchmark experiment, teacher audit, real-student learning-outcome study or physical-phone validation was conducted in this implementation update. Existing aggregate result files were preserved.


## Planned ethics-gated Asikon studies — protocol draft only

- [ ] Submit and obtain institutional approval for all four studies in [STUDY_PROTOCOL.md](STUDY_PROTOCOL.md) before recruitment or real-data collection.
- [ ] (a) External validation of frozen OULAD day-28 Logistic Regression on consenting Asikon students against end-of-semester outcomes; report ROC-AUC, calibration, recall at the prespecified threshold, and subgroup results only where explicitly consented and sufficiently sized. Label the model as UK distance-learning trained and not validated for Asikon users.
- [ ] (b) Compare fixed-parameter BKT (prior .30, learn .10, guess .20, slip .10) with the Laplace-smoothed running correct-rate baseline on next-answer correctness; persist predictions before answers and report dialogue/user-clustered bootstrap confidence intervals.
- [ ] (c) Complete at least 50 blinded paired teacher reviews comparing two free LLMs with the existing five-criterion rubric; report inter-rater agreement and provider/model/prompt provenance.
- [ ] (d) Run the support-offer feasibility pilot; report return within seven days and check-in completion only. Do not claim learning gains from this study.
- [ ] Verify separate explicit consent, pseudonymous export, retention, withdrawal and deletion of research rows before enrollment. Never export raw identifiers or learner message text.
- [ ] Confirm that no CoMTA fitting/training or benchmark-row import into the app occurred. CoMTA remains evaluation-only.
- [ ] Run `python -m unittest discover -s tests` on synthetic data and retain the generated analysis output as a reproducibility artifact without including participant-level rows.

These are planned studies, not completed results. Existing benchmark values above are unchanged. No real student data, teacher reviews, study outcomes or learning gains are claimed by this protocol draft.
