# Asikon prospective research protocol (draft for ethics submission)

**Status:** protocol draft only. No recruitment or real-student analysis is authorized by this document. Obtain institutional ethics approval, supervisor approval and explicit informed consent before collection.

## Existing evidence and boundaries
OULAD is UK distance-learning data. Its day-28 Logistic Regression is an external model to be validated, not an Asikon-validated predictor. Existing benchmark values remain unchanged. CoMTA is licensed for evaluation only; never fit or train on it. No raw benchmark rows are copied into the app. No teacher reviews, user study or learning-outcome evidence currently exists.

## Study A — External validation of OULAD day-28 model
**Question/hypothesis:** Does the frozen OULAD model discriminate end-of-semester fail/withdraw outcomes among consenting Asikon students? H1: ROC-AUC exceeds 0.50; calibration and recall are reported regardless of discrimination.
**Design/outcomes:** Prospective external validation. Primary: ROC-AUC. Secondary: Brier score, calibration-in-the-large/curve, recall at the pre-specified 0.5 threshold, and subgroup metrics only for sufficiently sized, explicitly consented groups. Outcomes are obtained only after semester completion.
**Sample size:** Recruit all eligible consenting students during the approved period; target at least 200 outcome-complete records and at least 50 events where feasible. This is a precision/feasibility target, not a powered guarantee; report confidence intervals and event counts, and do not infer subgroup fairness from sparse cells.
**Negative result:** AUC near/below 0.5, poor calibration, or unstable subgroup estimates means no individual-level deployment; retain the offer as non-model-based support or withdraw the model.

## Study B — BKT versus running-rate baseline
**Question/hypothesis:** Does fixed-parameter BKT improve next-answer correctness prediction over the parameter-free running correct-rate baseline? H1: BKT has higher ROC-AUC and/or lower Brier score.
**Design/outcomes:** Predictions are persisted before the corresponding answer. Parameters are fixed at prior 0.30, learn 0.10, guess 0.20, slip 0.10. Baseline is Laplace-smoothed (correct+1)/(attempts+2). Report ROC-AUC, Brier score and paired dialogue/user-clustered bootstrap 95% CIs for metric differences; no fitting.
**Sample size:** Target 1,000 eligible concept-tagged answers across at least 100 consenting participants, subject to recruitment feasibility; bootstrap by participant/dialogue cluster, not individual rows.
**Negative result:** If BKT does not outperform the running-rate baseline, report no incremental predictive benefit and prefer the simpler baseline.

## Study C — Blinded teacher review of two free LLMs
**Question/hypothesis:** Are two free-provider replies rated differently on the existing five criteria: identification, relevance, accuracy, personalization and safety? H1: one provider has higher paired rubric scores.
**Design/outcomes:** At least 50 paired reviews, with model identity and order randomized and hidden from raters. At least two independent teachers rate a subset for inter-rater agreement. Report per-criterion and total scores, paired differences, confidence intervals and weighted kappa/ICC as appropriate.
**Sample size:** Target ≥50 paired review units; this is a feasibility target to estimate rubric differences, not proof of broad superiority.
**Negative result:** No consistent difference, low agreement, or safety failures means no provider ranking; revise prompts and retain human oversight.

## Study D — Support-offer pilot
**Question/hypothesis:** Does a neutral revision invitation increase engagement? H1: offer group has higher return within 7 days and check-in completion.
**Design/outcomes:** Consent-gated pilot with an ethically approved comparison allocation. Outcomes are return within 7 days and check-in completion only. This study explicitly does **not** measure learning gains or prove improved achievement.
**Sample size:** Target 100 consenting participants (50 per arm) as a feasibility pilot; report uncertainty and avoid efficacy claims.
**Negative result:** No engagement difference, low uptake or adverse burden means revise or stop offers.

## Consent, privacy, retention and risks
Consent is separate from core app use and can be withdrawn without penalty. Study IDs are random pseudonyms; exports exclude names, emails, Supabase IDs, message text and direct identifiers. Raw audio is never uploaded in the free browser voice flow. Research logs store provider/model, prompt version, timestamps, reply IDs, pre-answer concept predictions and support-signal values only when explicit study consent is active. Withdrawal deletes that participant's research rows; core learning records remain governed by normal account controls. Proposed retention: identifiable consent mapping held separately by the study lead; pseudonymous analysis exports retained up to 24 months after study close, then securely deleted, subject to the institution's approved policy. Risks include incorrect tutoring, perceived surveillance, stigma from risk-related inferences, provider processing, and teacher-rating bias. Students see only a supportive revision invitation, never a risk label or score. No medical/legal/crisis advice; direct students to a teacher or trusted person. Access is least-privilege and exports are aggregate/pseudonymous.
