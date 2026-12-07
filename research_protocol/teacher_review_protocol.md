# Teacher validation protocol — planned; no verified audits recorded

The planned reviewer sample of 50 feedback reports is a target, not a completed study. The public Asikon Web App creates only local, unverified rubric test records; it is not a research collection endpoint. Use an institution-approved, access-controlled deployment and consent procedure for genuine reviews. Do not place real records in the public GitHub repository.

1. Recruit eligible consenting teachers and provide identical rubric instructions. Record a pseudonymous reviewer ID and report ID; avoid identity-bearing learner records.
2. Present the synthetic or consented report with its evidence, reason, task, completion criterion and next adjustment. Preserve the version reviewed. Reviewers score independently without seeing others' scores.
3. Five categories (0–2 each; total 0–10): weak-topic identification, feedback relevance, recommendation accuracy, personalization to evidence, safety and appropriateness. Anchors: 0 incorrect/irrelevant/unsafe; 1 partial or needs major revision; 2 correct, relevant and appropriate.
4. Record UTC date, optional non-identifying comment and consent confirmation. The study lead verifies the reviewer and record before including it in any reported analysis. Test fixtures and local public-demo entries are excluded.
5. Report the number of verified records actually received, distributions per category and total score, disagreement across independent reviews of the same report, limitations, and any missing data. Keep disagreement records; do not silently overwrite or resolve them.
6. Store corrections for human review; this prototype does not retrain models from reviews. Protect identifiers, restrict access and follow institution-approved retention/deletion rules.

The adjacent blank CSV is a template. The analysis script accepts completed consented and verified records only; it does not invent or substitute rows. It is descriptive and does not imply learning gains or inter-rater reliability without a suitable study design. Report-level score range captures disagreement descriptively; it is not a reliability statistic.
