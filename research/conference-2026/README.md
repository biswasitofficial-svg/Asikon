# ASIKON — ICLBHDE 2026 conference research release

**Completed experimental scope, 22 December 2026.** This is a research prototype and exploratory evaluation, not a finished thesis, production risk system, or proof of learning gains.

![Conference data analysis](risk-feature-optimization/ASIKON_FINAL_PPT_Matched_Data_Analysis.webp)

## Results

| Task | Baseline | Optimized | Metric |
|---|---:|---:|---|
| OULAD risk Day 14 | 66.68% | 70.19% | ROC-AUC |
| OULAD risk Day 28 | 69.69% | 74.72% | ROC-AUC |
| OULAD risk Day 28 | 64.76% | 69.54% | Accuracy |
| CoMTA OULAD-only external transfer | 60.04% | 63.85% | Accuracy |

OULAD next-assessment HGB: 84.49% ROC-AUC and 76.38% accuracy. This separate endpoint is not academic risk or concept mastery. BKT/DKT-LSTM/memory/attention are score-sequence proxy models rather than canonical concept-conditioned systems.

The student-wise 60/20/20 partitions use training-only grouped CV and validation-only threshold selection. The historical test was reused. The Day 28 student-cluster bootstrap interval for AUC improvement is +4.11 to +5.96 percentage points (exploratory); at threshold 0.5 false alerts fell from 736 to 592, recall remained 53.7%. Day 14 and Day 28 have different eligible cohorts.

StudyChat exploratory experiments are retained for transparency, but excluded from the conference headline because label suitability and false alerts were inadequate. CoMTA was never used for training. CoMTA transfer is exploratory; only aggregate insights are published, no licensed data or dataset derivatives, learner records, predictions, or fitted CoMTA artifacts. MathDial, independent concept-level validation, teacher reviews (0 verified) and a real-student pilot remain future work. No claim of outperforming all prior papers.

## Files
- [Headline aggregate results](headline_results.json)
- [Risk optimization report](risk-feature-optimization/ASIKON_Risk_Optimization_Report.md)
- [Risk optimization code](risk-feature-optimization/risk_optimize.py)
- [Sequence proxy code](split-60-20-20/sequence_score_tracing_60.py)
- [Assessment-performance code](split-60-20-20/optimize_sequence_risk_60.py)
- [Methodology 01](risk-feature-optimization/ASIKON_Methodology_01_Final_Original_Style.webp)
- [Methodology 02](risk-feature-optimization/ASIKON_Methodology_02_Final.webp)

## Reproduction
Use the source datasets from their authorized providers. No datasets or student-level outputs are included. Install Python 3.12, numpy, pandas, scipy, scikit-learn, matplotlib, xgboost, lightgbm, threadpoolctl, narwhals and PyTorch for the deep sequence proxies. The OULAD archive checksum is checked in the code. Set ASIKON_OULAD_ARCHIVE to the local ZIP and run risk-feature-optimization/risk_optimize.py. See the exact run configuration and aggregate outputs. The original sequence experiments also accept a locally authorized StudyChat archive to reproduce the supplementary comparisons; CoMTA evaluation requires its separately authorized local input and uses --comta only for evaluation. Do not train on CoMTA or redistribute the dataset. See upstream [OULAD](https://doi.org/10.1038/sdata.2017.171) and [CoMTA study](https://doi.org/10.1145/3706468.3706501).

Data source restrictions are not changed by publishing the code. Research is separate from the student application.
