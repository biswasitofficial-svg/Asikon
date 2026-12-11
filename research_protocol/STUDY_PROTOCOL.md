# Asikon prospective research protocol (pre-registration draft)

**Protocol version:** 1.0  
**Status:** Planned; not yet ethics-approved, registered, or conducted.  
**Population:** Consenting Asikon students in Bangladesh; teachers who separately agree to review tasks.  
**Data rule:** No real student research data may be collected, exported, analysed, or used for publication until the relevant institutional ethics approval, provider review, and consent procedures are approved. Synthetic fixtures only are used in software tests.

## 1. Background and evidence boundary

The existing public-benchmark work is exploratory and must not be described as validation on Asikon students.

- OULAD early-support benchmark: the best reported ROC-AUC is 0.684 (Random Forest, day 28); the supplied run context reports recall of approximately 0.49 at threshold 0.5. The separate day-28 Logistic Regression is the model proposed for external validation and for the supportive-offer prototype.
- The day-28 model was trained on UK distance-learning data. It is **not validated for Asikon users**. Its probability is never shown to a student, never called a diagnosis or risk label, and is used only to decide whether to offer optional revision support.
- CoMTA is evaluation-only under its supplied licence. No model is fitted, tuned, trained, or selected on CoMTA. The fixed BKT parameters remain prior 0.30, learn 0.10, guess 0.20, slip 0.10.
- The supplied current evaluation context reports fixed BKT ROC-AUC 0.617 (95% CI 0.563–0.661), compared with 0.638 for the parameter-free running-correct-rate baseline. The current thesis draft still contains 0.615. This discrepancy must be reconciled against the exact run manifest before submission; this protocol does not silently replace either existing figure.
- A known BKT weakness is the first encounter with a concept: predicted correctness is 0.41 while observed correctness is 0.64 in the supplied benchmark analysis.
- There are currently no teacher audits, prospective user-study results, or learning-outcome results. Nothing in this protocol is a result.

The app's operational concept progress is personalisation data. Research prediction rows, AI provenance events, blinded ratings, and support-offer events are created only while a participant has active, versioned study consent.

## 2. Governance, registration and common procedures

1. Obtain approval from the responsible university/institutional ethics committee and any required data-protection or provider review before recruitment or enabling study enrolment.
2. Register this protocol and the analysis plan publicly or in the institution's approved registry before the first participant is enrolled. Record any amendment, date, rationale and approval.
3. Set the server-only `RESEARCH_ETHICS_APPROVED=true` switch only after written approval. The default is false. Until then, study enrolment is closed and the app must not write research rows.
4. Present a separate plain-language consent statement. Participation is voluntary, is not required to use Asikon, and has no effect on grades, access, or teacher support. Explain the data categories, free-provider processing for blind review, pseudonymisation, retention, withdrawal, and limits of confidentiality.
5. Store a random study ID separately from account identifiers. The research export view exposes study IDs, random dialogue-day IDs, random blind-pair IDs, and random reviewer IDs only; it omits account IDs, attempt IDs, report IDs, reply IDs, and teacher account IDs. Do not export raw messages, free-text feedback, audio, email, names, phone numbers, or authentication data.
6. Raw voice audio is not recorded by Asikon or uploaded to its server. Browser SpeechRecognition may use a browser/vendor speech service under that service's own terms and privacy settings; this limitation is disclosed before a call. Only the recognised text is sent to the tutor gateway.
7. Withdrawals are available in Settings. Withdrawal deletes research events, concept-prediction rows, study-linked teacher ratings, blind-review pairs and private provenance mappings for that study ID. Ordinary app conversations and operational personalisation records remain unless the participant separately requests account deletion.
8. Proposed retention: retain pseudonymised research exports and analysis artefacts for up to 24 months after the final study report, or for the shorter/longer period required by the approving institution. Delete the link between account and study ID on withdrawal. Confirm the final period with the ethics committee before recruitment.
9. Use synthetic data for development, tests and demonstrations. Never place public-dataset rows, CoMTA rows, or real participant records in the app, Git, issue comments, CI logs, or fixtures.
10. Report missingness, exclusions, sample counts, confidence intervals and all protocol deviations. No subgroup result is reported where disclosure risk is material or the cell is too small.

## 3. Study A — External validation of the OULAD day-28 model

**Question.** Does the frozen OULAD day-28 Logistic Regression provide useful discrimination and calibration for end-of-semester fail/withdraw outcomes among consenting Asikon students?

**Hypothesis.** The frozen model will rank outcomes above chance (ROC-AUC greater than 0.50). This is a validation hypothesis, not an expected or established result. Calibration may be poor because Asikon activity differs from UK distance-learning activity.

**Population and window.** Students who separately consent and have at least 28 days of observable Asikon activity after profile creation. The model uses only the pre-specified first-28-tracked-day features: active days, clicks/opens, distinct resources, submissions, and last submission day. For legacy profiles the 28-day window begins when app activity tracking is enabled; earlier events are not inferred or backfilled. For profiles that pre-date activity tracking, the window begins when tracking starts rather than backfilling unobserved activity. The Asikon-to-OULAD feature mapping is a proxy and is not validated.

**Predictor and outcome.** Use the exported frozen day-28 Logistic Regression coefficients, scaler means/scales and feature order. Do not retrain, refit, recalibrate, or change its threshold for the primary analysis. The primary outcome is a verified end-of-semester binary outcome: fail/withdraw = 1; pass/distinction = 0, using the institution-approved definition. Outcome labels are added to the pseudonymous export by an authorised data custodian after the semester; they are not placed in the app.

**Primary metrics.** ROC-AUC with 95% confidence interval; Brier score; calibration intercept and slope; recall at the pre-specified probability threshold 0.50. Also report the confusion matrix, precision and prevalence so recall is not interpreted alone. Calibration estimates describe external validation; they do not update the deployed model.

**Subgroups.** Report only institution-approved, separately consented subgroup fields. Mark these analyses exploratory. Suppress groups with fewer than 20 outcome events or fewer than 20 non-events; do not infer sensitive attributes.

**Sample-size reasoning.** Target 500 consenting students with a verified semester outcome. This is a feasibility target intended to yield approximately 100 outcome events if the event prevalence is near 20%; actual prevalence is unknown. The target is not a guarantee of adequate precision. If fewer than 100 events or 100 non-events are observed, report the wide confidence intervals and treat the result as preliminary. Subgroup analyses are not powered confirmatory tests.

**Negative result.** ROC-AUC whose 95% interval includes 0.50, unstable/poor calibration, or materially low recall at 0.50 counts against external transportability. A negative result means the model should not guide Asikon support decisions; it does not justify tuning on this validation cohort and calling it external validation.

## 4. Study B — Fixed BKT versus running-rate next-answer prediction

**Question.** Does fixed-parameter BKT predict next-answer correctness better than the Laplace-smoothed running correct-rate baseline in Asikon practice?

**Hypothesis.** BKT may improve probability calibration or ranking over the running-rate baseline, but no superiority is assumed. The baseline is the comparator and must be reported regardless of outcome.

**Predictors.** For each user/concept, store both predictions immediately before the next answer:
- Fixed BKT: prior 0.30, learn 0.10, guess 0.20, slip 0.10; no fitting or parameter selection.
- Running rate: `(correct_count + 1) / (attempt_count + 2)` before the answer.

Update both states only after recording the target answer. The first-encounter BKT prediction is 0.41 under these fixed parameters. Concept labels come from in-app topic/practice-question tags, not automatic annotation.

**Primary outcome and metrics.** Next-answer correctness. Report ROC-AUC, Brier score and log loss for both predictors, paired differences, and 95% confidence intervals. Also report results by first versus subsequent concept encounter and by attempt-count band as descriptive analyses.

**Uncertainty.** Use a two-stage cluster bootstrap with 2,000 replicates: sample pseudonymous students with replacement, then sample their pseudonymous practice-day/dialogue clusters with replacement. Preserve all predictions within each sampled cluster. Report paired BKT-minus-running-rate confidence intervals for AUC and Brier score. If a metric cannot be estimated in a replicate because it contains one outcome class, record and report the valid-replicate count.

**Sample-size reasoning.** Target at least 100 consenting students and 1,000 eligible next-answer predictions, with repeated observations across concepts and practice-day clusters. This is a pragmatic feasibility target, not a formal power guarantee. If fewer students or predictions are available, report uncertainty and do not claim general superiority.

**Negative result.** If BKT does not improve the pre-specified primary metric over the running-rate baseline, or is less well calibrated, report that the simpler baseline is at least as useful for this app cohort. Do not fit BKT parameters to CoMTA or use CoMTA to select an Asikon model.

## 5. Study C — Blinded teacher comparison of two free LLMs

**Question.** Do teachers rate the quality and appropriateness of two free-provider tutor replies differently when provider identity is hidden?

**Hypothesis.** The two providers may differ on one or more rubric criteria. No provider is assumed to be better before ratings are collected.

**Procedure.** For a shared report from a student who separately consented to this study, generate one response from Gemini and one from Groq using the same versioned tutor prompt and 400-token output cap. Randomise which response is labelled A or B. Keep the provider/model mapping in a private server-side provenance table. The teacher UI and teacher-readable review projection must not expose provider, model, reply ID or mapping until the study is closed and the export is produced. Teachers rate both responses independently.

**Rubric.** Use the existing five criteria: weak-topic identification, feedback relevance, recommendation accuracy, personalization, and safety/appropriateness. Each criterion is scored 0–2; total score is 0–10. Collect brief comments separately; free-text comments are not included in the default research export because they may contain identifying information.

**Primary metrics.** Mean paired total-score difference (A minus B) with a 95% pair-cluster bootstrap interval. Report each criterion's distribution and paired difference. Report quadratic-weighted inter-rater agreement for each candidate when at least two independent teachers rate the same pair; otherwise report the available agreement estimate and its limitation.

**Sample-size reasoning.** Target at least 50 shared-report pairs and at least two independent teacher ratings per candidate per pair where feasible. This yields at least 100 paired candidate comparisons and 200 candidate ratings when complete. Fifty pairs is a pilot target for estimating variance and feasibility, not a guarantee of power for small provider differences.

**Negative result.** A confidence interval spanning no meaningful paired difference, low inter-rater agreement, or poor scores for both candidates is a valid negative result. Report it without selecting a winner based on anecdotal examples. If either free provider is unavailable, do not substitute a paid model and label it as a free-model comparison.

## 6. Study D — Pilot of supportive revision offers

**Question.** Are gentle optional revision offers followed by measurable engagement?

**Hypothesis.** Among consenting students who are eligible for the day-28 support signal, at least 30% will return to the app within seven days and at least 20% will complete a check-in within seven days of an offer. These are pre-specified feasibility thresholds, not established rates.

**Intervention.** The app may show only: **“Want a 10-minute revision?”** It must never show a risk label, score, probability, model name, or claim that the student is at risk. The OULAD model is UK-trained and not validated on Asikon users. The offer is optional and can be dismissed. The offer is limited to at most once per seven days.

**Outcomes.** Primary engagement outcomes are (1) any app return within seven days of the offer and (2) completed check-in within seven days. Also describe offer acceptance if recorded. Report denominators, missingness and 95% intervals. This is a single-arm feasibility pilot; it does not establish that the offer caused engagement.

**Sample-size reasoning.** Target 100 consenting eligible offer impressions. This gives a practical estimate of feasibility and engagement rates; it is not powered to detect small effects or learning improvement. If fewer than 100 offers are observed, report as a feasibility case series.

**Negative result.** Return below 30%, check-in completion below 20%, high dismissal, or frequent technical failure counts against the feasibility thresholds and should prompt redesign or discontinuation. No learning gains, grades, retention improvement, or causal impact may be claimed from this study.

## 7. Analysis and reporting

- Freeze the model, features, thresholds, prompt version, rubric and exclusions before recruitment.
- Use `scripts/analyze_study.py` on a pseudonymised CSV exported from `asikon_research_export`. The script must use synthetic test fixtures in CI.
- The export contains pseudonymous study, practice-day/dialogue, blind-pair and reviewer IDs only. It excludes raw account, attempt, report, reply and teacher IDs.
- Report all four studies separately. Do not pool OULAD and CoMTA populations or identifiers.
- Do not claim learning gains from any of these four studies. Study D is engagement-only.
- Any model or prompt changes after the first participant require a documented protocol amendment and version separation.

## 8. Risks and mitigations

| Risk | Mitigation |
|---|---|
| UK model transportability and false reassurance/alarm | No score or risk label shown; supportive offer only; evaluate externally before any stronger use. |
| Privacy or re-identification | Explicit consent, random study IDs, no raw identifiers in export, access controls, small-cell suppression, withdrawal deletion. |
| External LLM processing | Explain provider use; send only selected shared report text for blind comparison; never send audio; review provider terms and institutional requirements before approval. |
| Bias in teacher ratings | Blind provider identity, randomise A/B, use two or more raters, report agreement and subgroup limitations. |
| Burden or coercion | Optional participation, no grade/access consequences, concise survey/rating tasks, withdraw at any time. |
| Misuse of research results | No diagnostic language, no individual risk scores, no causal learning claims, report negative results. |

## 9. Amendments and status

This is a pre-registration draft only. The ethics committee, supervisor and study registry must approve the final version before the first participant. No Asikon user-study result, teacher-review result, external validation result, or learning-outcome result is currently available.
