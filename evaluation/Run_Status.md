# Experiment and validation status

| Component | Status |
|---|---|
| OULAD Logistic Regression, Random Forest, XGBoost at 14 and 28 days | Completed on official data. |
| CoMTA fixed BKT | Evaluation completed on official annotations. Fitting is prohibited by the supplied license. |
| DKT, full AKT and LLMKT | Pending. Neural fitting requires authorized data or independently pretrained models. No LLM credential was configured. |
| Streamlit application | Eight views and the two-day check-in passed the browser smoke test. |
| Teacher audit | Local save tested against a temporary database. No real audit has been recorded. |
| Real calls and quantitative learning impact | Future study. |
| Institutional report format | Standard draft used pending the university template. |

## Reproducibility checks

- Reran dataset checksum verification, OULAD training and fixed CoMTA BKT evaluation from a fresh project directory. Both metrics CSVs matched the reference runs byte for byte.
- Browser automation opened all eight views, confirmed an incorrect answer was retained for follow-up, confirmed a correct answer removed it, and added a mapped CoMTA concept to the synthetic profile.
- Four automated research checks passed. The teacher rubric persistence check uses a temporary database.
- Primary publisher metadata was checked for the five DOI references and the arXiv DKT reference.


## Asikon prospective study implementation status — 2026-12-12

- Four studies are specified in `research_protocol/STUDY_PROTOCOL.md`: OULAD day-28 external validation, fixed BKT versus running-rate next-answer prediction, blinded teacher comparison of two free providers, and a seven-day engagement-only support-offer pilot.
- Status for all four: **planned; not ethics-approved, not registered, and not conducted**. No real Asikon student data has been analysed.
- The OULAD day-28 Logistic Regression remains a UK distance-learning model and is not validated for Asikon users. Its in-app use is limited to a gentle optional revision offer; students never see a risk score or label.
- CoMTA remains evaluation-only. No model training, fitting or parameter selection on CoMTA is permitted.
- Research enrollment is server-gated and defaults closed. Synthetic-only tests cover the gateway, voice loop, concept predictions, quota checks, consent withdrawal and analysis metrics.
- No teacher reviews, user-study evidence or learning-outcome evidence have been added. No benchmark result in the existing tables was changed.
