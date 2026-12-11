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
- [ ] Review and approve `research_protocol/STUDY_PROTOCOL.md` with the institutional ethics committee and register it before recruitment.
- [ ] Keep `RESEARCH_ETHICS_APPROVED=false` until written ethics approval and provider/data-protection review are complete.
- [ ] Do not collect real participant data until separate, versioned, voluntary study consent is recorded.
- [ ] Complete Study A external validation only after verified end-of-semester outcomes are joined by the authorised data custodian; report calibration and subgroup limitations.
- [ ] Complete Study B with both fixed BKT and running-rate pre-answer predictions and user/dialogue-clustered bootstrap intervals; never fit on CoMTA.
- [ ] Complete Study C with at least 50 blinded report pairs where feasible, provider mapping withheld from teachers, and inter-rater agreement reported.
- [ ] Complete Study D as an engagement-only pilot (seven-day return and check-in completion); do not claim learning gains.
- [ ] Export only `asikon_research_export`, which uses pseudonymous study/day/pair/reviewer IDs and omits raw account, attempt, report, reply and teacher IDs.
- [ ] Verify withdrawal deletes research events, predictions, study-linked reviews and private provenance mappings while leaving ordinary learning records intact.
- [ ] Run `python -m unittest discover -s tests` and `cd docs && npm test && npm run build`; retain synthetic-only test evidence.


No new model training, benchmark experiment, teacher audit, real-student learning-outcome study or physical-phone validation was conducted in this implementation update. Existing aggregate result files were preserved.
