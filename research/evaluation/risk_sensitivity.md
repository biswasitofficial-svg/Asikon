# ASIKON course-level sensitivity analysis

Run `OMP_NUM_THREADS=1 python research/scripts/risk_sensitivity.py OULAD.zip` with the same dependencies as temporal_calibration.py. The archive must expose the CSV files at its root.

The 2013 development population excludes 2014J identities. Each enrollment contributes one prediction per eligible horizon. Day 14 includes 11,112 enrollments and day 28 includes 10,848. The outcome combines failure and withdrawal. Five student-grouped folds share the same test rows across four raw HGB policies.

| Policy index | Fit | Threshold |
|---|---|---|
|0|Original training subset|0.5|
|1|Original training subset|Global recall target|
|2|Training plus unused calibration subset|Global recall target|
|3|Same as 2|Module-specific where the threshold subset has at least 20 of each class, otherwise global|

Selection maximizes precision at recall ≥75% on the threshold subset. The minimum count is an exploratory design choice. Policy 3 was motivated by observed module differences on these same folds. Treat results as exploratory. No independent confirmation or local student validation.

Day 28 policy 3 recovered 23 additional positives in aggregate over policy 1 and added 41 false alerts. The paired recall difference was +0.48 percentage points (95% interval −0.43 to +1.44). FFF improved from 64.2% to 75.9% recall while GGG fell from 96.6% to 73.7%. AAA had only 58 positives and remained at 55.2%. Retain policy 1 for comparison. Evaluate a predeclared alert budget and module-specific performance prospectively before deployment. Course context motivation includes [Gašević et al.](https://www.sciencedirect.com/science/article/pii/S1096751615300038).

## Reproduction output

Each horizon starts with positive count then TP and FP pairs for policies 0 through 3. Metric columns are recall, precision and F1. Each index pair gives lower and upper percentile limits for first minus second from 2,000 paired student cluster resamples conditional on fixed predictions. These intervals omit refitting variability. Module lines give enrollments, positives and metrics for policies 1 and 3.

```
14 [5061 2579 1614 3811 3169 3770 3137 3828 3207] [[0.5096 0.6151 0.5574]
 [0.753  0.546  0.633 ]
 [0.7449 0.5458 0.63  ]
 [0.7564 0.5441 0.6329]]
1 0 [[ 0.2323 -0.0787  0.0656]
 [ 0.2553 -0.0594  0.0858]]
2 1 [[-0.0145 -0.0041 -0.0072]
 [-0.0017  0.0038  0.0014]]
3 2 [[ 0.0046 -0.0061 -0.0017]
 [ 0.0185  0.0027  0.0077]]
3 1 [[-0.0048 -0.0068 -0.0054]
 [ 0.0115  0.0034  0.0054]]
AAA 335 58 [[0.569, 0.264, 0.361], [0.569, 0.27, 0.367]]
BBB 3385 1527 [[0.815, 0.547, 0.655], [0.738, 0.565, 0.64]]
DDD 2517 1376 [[0.743, 0.615, 0.673], [0.759, 0.619, 0.682]]
EEE 747 281 [[0.673, 0.537, 0.597], [0.801, 0.493, 0.611]]
FFF 3249 1489 [[0.688, 0.576, 0.627], [0.757, 0.539, 0.63]]
GGG 879 330 [[0.9, 0.378, 0.533], [0.824, 0.397, 0.536]]
28 [4797 2418 1388 3583 2870 3567 2851 3606 2911] [[0.5041 0.6353 0.5621]
 [0.7469 0.5552 0.637 ]
 [0.7436 0.5558 0.6361]
 [0.7517 0.5533 0.6374]]
1 0 [[ 0.2308 -0.09    0.0645]
 [ 0.2566 -0.07    0.0862]]
2 1 [[-0.0098 -0.0033 -0.0053]
 [ 0.003   0.0045  0.0032]]
3 2 [[-0.0004 -0.008  -0.0046]
 [ 0.0168  0.003   0.0072]]
3 1 [[-0.0043 -0.0075 -0.0057]
 [ 0.0144  0.0039  0.0068]]
AAA 335 58 [[0.552, 0.276, 0.368], [0.552, 0.258, 0.352]]
BBB 3289 1431 [[0.717, 0.593, 0.649], [0.762, 0.564, 0.648]]
DDD 2439 1298 [[0.859, 0.592, 0.701], [0.743, 0.64, 0.688]]
EEE 740 274 [[0.69, 0.538, 0.605], [0.766, 0.502, 0.607]]
FFF 3169 1409 [[0.642, 0.585, 0.612], [0.759, 0.552, 0.639]]
GGG 876 327 [[0.966, 0.383, 0.548], [0.737, 0.403, 0.521]]
```
