// Generated from committed evaluation CSVs and run manifests. Aggregate data only.
export const evidence = {
  "kt": [
    {
      "model": "BKT fixed",
      "fold": "1",
      "n": 165.0,
      "roc_auc": 0.5736849838377902,
      "pr_auc_ap": 0.5552802271539411,
      "accuracy": 0.5636363636363636,
      "precision": 0.5964912280701754,
      "recall": 0.40963855421686746,
      "f1": 0.4857142857142857,
      "brier": 0.26277296352371066
    },
    {
      "model": "BKT fixed",
      "fold": "2",
      "n": 118.0,
      "roc_auc": 0.5882523148148148,
      "pr_auc_ap": 0.6084616794897718,
      "accuracy": 0.5508474576271186,
      "precision": 0.6341463414634146,
      "recall": 0.40625,
      "f1": 0.49523809523809526,
      "brier": 0.25430183213282564
    },
    {
      "model": "BKT fixed",
      "fold": "3",
      "n": 108.0,
      "roc_auc": 0.596093477502616,
      "pr_auc_ap": 0.6387251764230324,
      "accuracy": 0.4722222222222222,
      "precision": 0.5555555555555556,
      "recall": 0.32786885245901637,
      "f1": 0.41237113402061853,
      "brier": 0.2628070916219163
    },
    {
      "model": "BKT fixed",
      "fold": "4",
      "n": 102.0,
      "roc_auc": 0.5372257053291536,
      "pr_auc_ap": 0.6197563746969516,
      "accuracy": 0.46078431372549017,
      "precision": 0.5454545454545454,
      "recall": 0.3103448275862069,
      "f1": 0.3956043956043956,
      "brier": 0.26723991621111826
    },
    {
      "model": "BKT fixed",
      "fold": "5",
      "n": 131.0,
      "roc_auc": 0.7223979298447384,
      "pr_auc_ap": 0.8490947675476093,
      "accuracy": 0.6259541984732825,
      "precision": 0.8461538461538461,
      "recall": 0.5851063829787234,
      "f1": 0.6918238993710691,
      "brier": 0.20438779265273457
    },
    {
      "model": "BKT fixed",
      "fold": "pooled",
      "n": 624.0,
      "roc_auc": 0.6146622474747476,
      "pr_auc_ap": 0.6711407511134141,
      "accuracy": 0.5416666666666666,
      "precision": 0.6594827586206896,
      "recall": 0.425,
      "f1": 0.5168918918918919,
      "brier": 0.2496499893578445
    }
  ],
  "risk": [
    {
      "model": "Logistic Regression",
      "window": 14.0,
      "n": 5457.0,
      "roc_auc": 0.6553409655880731,
      "pr_auc_ap": 0.584885257663712,
      "accuracy": 0.617372182517867,
      "precision": 0.5762299074525086,
      "recall": 0.49271137026239065,
      "f1": 0.5312079030085317,
      "brier": 0.2295907148104677
    },
    {
      "model": "Random Forest",
      "window": 14.0,
      "n": 5457.0,
      "roc_auc": 0.646672566077398,
      "pr_auc_ap": 0.5782727255959501,
      "accuracy": 0.6177386842587502,
      "precision": 0.5827640567524961,
      "recall": 0.4618908788004998,
      "f1": 0.5153345724907064,
      "brier": 0.23179610480558374
    },
    {
      "model": "XGBoost",
      "window": 14.0,
      "n": 5457.0,
      "roc_auc": 0.6434089689941582,
      "pr_auc_ap": 0.57666184693917,
      "accuracy": 0.6131574124977094,
      "precision": 0.5752855659397715,
      "recall": 0.4614743856726364,
      "f1": 0.5121331176334643,
      "brier": 0.23318445682525635
    },
    {
      "model": "Logistic Regression",
      "window": 28.0,
      "n": 5457.0,
      "roc_auc": 0.6718471633765164,
      "pr_auc_ap": 0.6161764013544268,
      "accuracy": 0.6312992486714312,
      "precision": 0.5862527716186253,
      "recall": 0.550603915035402,
      "f1": 0.5678694158075601,
      "brier": 0.22573549238054028
    },
    {
      "model": "Random Forest",
      "window": 28.0,
      "n": 5457.0,
      "roc_auc": 0.6838044412123221,
      "pr_auc_ap": 0.6317429152365688,
      "accuracy": 0.6432105552501375,
      "precision": 0.6189727463312369,
      "recall": 0.4918783840066639,
      "f1": 0.5481550243676027,
      "brier": 0.22137998658769537
    },
    {
      "model": "XGBoost",
      "window": 28.0,
      "n": 5457.0,
      "roc_auc": 0.6776660739089952,
      "pr_auc_ap": 0.6248197076571516,
      "accuracy": 0.6426608026388125,
      "precision": 0.6181246726034573,
      "recall": 0.4914618908788005,
      "f1": 0.5475638051044084,
      "brier": 0.2235274761915207
    }
  ],
  "ktRun": {
    "seed": 37,
    "revision": "c61f335f89005161b6ef439872cc1735bee26745",
    "sha256": "fdfebc0108bec3f6eab0839a5ccc8b58f24ba4c0e55e2511e67c7116845de9e1",
    "fitted": false,
    "neural_fitted": false,
    "fixed_bkt_parameters": [
      0.3,
      0.1,
      0.2,
      0.1
    ],
    "dialogues_loaded": 153,
    "usable_dialogues": 151,
    "usable_turns": 624,
    "excluded_turns": 285,
    "concepts": 164,
    "source": "https://github.com/umass-ml4ed/dialogue-kt"
  },
  "riskRun": {
    "seed": 37,
    "archive_sha256": "f2ed1902616c1fe8d2824d872c0b7d2d72be435bf0124d077044fe4be2c6d3e4",
    "enrollments": 27322,
    "students": 24660,
    "train_enrollments": 21865,
    "test_enrollments": 5457,
    "start_of_course_registered": true,
    "cutoffs_exclusive": [
      14,
      28
    ],
    "source": "https://doi.org/10.24432/C5KK69"
  }
};
