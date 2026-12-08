# Research features for the student app

The conference abstract asks whether early activity and dialogue evidence can guide timely feedback on a specific weak topic. The current app already records practice, lists unresolved questions, schedules check-ins and supports teacher sharing. The next product question is whether a learner can follow one difficulty from first attempt to next-day review. [Current app](../docs/src/main.js) · [Implementation checklist](../docs/IMPLEMENTATION_CHECKLIST.md)

| Priority and location | Proposed addition | Evidence required before display |
|---|---|---|
| 1 · Chat, daily check-in | Start with the last unresolved question and its date. After the retry, show “Answered correctly” or “Review again” and the next review time. Let the learner skip or correct the summary. | Link the original attempt and retry to the same learner and question. A skipped or missing retry stays unassessed. |
| 2 · Learning, topic details | Add “Why this task?” with the triggering attempt, one short activity, an approved reading and a criterion for completing the task. | Record a teacher-approved material version and concept mapping. Show a missing-resource state when no match exists. |
| 3 · Dashboard, Progress | Add a 14/28-day evidence panel showing the observation window, activity coverage and available assessment evidence. | Show an individual risk estimate only after mapping live features to the training definitions and validating calibration and error rates on consented local data. Show evidence coverage in the meantime. |
| 4 · Teacher report | Show original difficulty, recommendation, resource version, next-day outcome and teacher correction together. Preserve the reviewed report version and real reviewer timestamp. | Extend existing consented sharing and the five-part rubric. Count only verified independent reviews. |
| 5 · Research view | Give researchers a separate aggregate view of dataset, evaluation unit, model, window and metric, with limitations and links to the experiment artifacts. | Keep CoMTA dialogue evaluations and OULAD enrollments separate. Check subgroup coverage before displaying any fairness comparison. |

The stored OULAD Random Forest results have ROC-AUC 0.647 at day 14 and 0.684 at day 28 on 5,457 test enrollments. The fixed CoMTA BKT baseline has pooled ROC-AUC 0.615 on 624 evaluated observations. These figures support an offline benchmark view. They do not establish a probability for a current app user or a learning gain. CoMTA training/production rights, local cohort evaluation and real teacher audits remain open. The abstract's dataset list should be reconciled with the adopted CoMTA-only Track A scope before submission. [Risk metrics](../evaluation/risk_metrics.csv) · [KT metrics](../evaluation/kt_metrics.csv) · [Run status](../evaluation/Run_Status.md) · [Teacher protocol](teacher_review_protocol.md)

## Optional features after the More redesign

| Order | Feature | First deliverable |
|---|---|---|
| 1 | Review queue | Let the learner select one unresolved question for tomorrow’s check-in and see when it is due. |
| 2 | Quiet days | Choose study weekdays and pause invitations until a specific date in Preferences. |
| 3 | Sharing history | In Data & privacy, show which report each teacher can access and the last sharing change. |
| 4 | Weekly recap | In Activity, group retries and unresolved questions by topic and week, with links to the underlying attempts. |
| 5 | Device check | In Help, test microphone and notification permissions before the first scheduled voice session. |

These are proposed additions. Release gates for a real pilot include provider configuration, a physical Android call and next-day follow-up, participant consent, and verified teacher recruitment. Research submission also requires actual audit evidence, reconciliation of the abstract with the adopted dataset scope and supervisor review. [Implementation checklist](../docs/IMPLEMENTATION_CHECKLIST.md) · [Submission checklist](SUBMISSION_CHECKLIST.md)
