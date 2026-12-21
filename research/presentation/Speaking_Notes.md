# Ten-minute defense script

| Timing | Slide | Speaking notes |
|---|---|---|
| 0:00–0:30 | 1 | Introduce the project and the two support decisions it studies: who may need help and which concept to revisit. |
| 0:30–1:20 | 2–3 | Explain that activity indicates engagement while tutoring interactions can supply concept-level evidence. Give an example of a learner logging in regularly but struggling with fractions. |
| 1:20–2:10 | 4–5 | Explain the research gap and read the revised RQ2. The two datasets have different students, so RQ2 tests prediction windows within OULAD. |
| 2:10–2:55 | 6–7 | Introduce BKT, DKT and attentive tracing, then distinguish CoMTA annotation labels from OULAD course outcomes. |
| 2:55–3:55 | 8 | Explain dialogue grouping, student grouping, exclusive cutoffs and the shared risk cohort. Note that submission counts can be observed while grade-release timing is unavailable. |
| 3:55–4:35 | 9 | Walk through the two tracks and the synthetic profile. Explain that the feedback service reads source provenance and intervention rules. |
| 4:35–5:40 | 10 | Explain that BKT reached 0.615 ROC-AUC and 0.517 F1 on out-of-fold CoMTA turns. Describe the small benchmark, annotation assumptions and independent held-out dialogues. |
| 5:40–6:55 | 11 | Point to the day-28 Random Forest ROC-AUC of 0.684 and the day-28 logistic regression F1 of 0.568. Explain that different metrics answer different evaluation questions. |
| 6:55–8:05 | 12 | Show a wrong answer, the generated practice recommendation, and the corrected response the next day. Show that the concept leaves the shortlist. |
| 8:05–8:50 | 13 | Describe the rubric and the local audit log. State that verified teacher reviews are pending. |
| 8:50–9:35 | 14 | Discuss matched-data needs, subgroup checks and evaluation in an actual course. |
| 9:35–10:00 | 15 | Summarize the two reproduced experiments and the demonstrated follow-up workflow. Invite questions. |

## Twenty defense questions

1. **What did you train?** Logistic regression, random forest and XGBoost. CoMTA was used to evaluate a fixed BKT model under its evaluation-only license.
2. **What is a knowledge component?** An annotation identifying the concept used in an observed response.
3. **What is predicted in CoMTA?** The correctness of the next labeled response given current concept tags and earlier labeled turns.
4. **How much CoMTA data was used?** 624 labeled turns from 151 usable dialogues, spanning 164 distinct concepts.
5. **Why split by dialogue?** Related turns otherwise appear in training and test.
6. **Why use student groups in OULAD?** Multiple enrollments can belong to one student.
7. **What is academic risk here?** Fail or Withdrawn in the final outcome label.
8. **Why use day 14 and day 28?** The comparison quantifies how additional early observation affects held-out prediction.
9. **What is the common cohort?** Start-of-course registrations eligible through day 28, used for both windows.
10. **How were late data excluded?** Activity and submission dates must fall strictly before the cutoff.
11. **Why omit assignment grades?** Their visibility timestamp is unavailable.
12. **What was the strongest CoMTA result?** BKT, ROC-AUC 0.615 for fixed BKT on pooled dialogue-grouped predictions.
13. **What was the strongest OULAD result?** Day-28 Random Forest ranked best by ROC-AUC, 0.684.
14. **Does the same model lead by F1?** Day-28 logistic regression had the highest OULAD F1, 0.568 at threshold 0.5.
15. **What does Brier score measure?** Mean squared error of probabilistic predictions.
16. **Why is the profile synthetic?** The two datasets cover independent student populations.
17. **How is feedback grounded?** A curated topic map selects a practice step and links to its learning reference.
18. **How do you prevent unsupported teacher validation claims?** Counts come from actual submissions and are separate from test fixtures. Verified reviews are pending.
19. **What is the difference between AKT-style and the published AKT?** The available code implements compact causal distance-decayed attention. Evaluation of a model trained on separately authorized data and reproduction of full AKT are future work.
20. **What will you evaluate next?** Teacher rubric evidence, performance by subgroup, matched-data integration and learning outcomes in a consented study.
