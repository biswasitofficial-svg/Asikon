"""Nested student-grouped StudyChat development ablation, no calibration/test scoring."""
import argparse
import json
import platform
from collections import Counter
from pathlib import Path

import numpy as np
import pandas as pd
import sklearn
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import average_precision_score, roc_auc_score, brier_score_loss
from sklearn.model_selection import StratifiedKFold
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

from prefix_feature_audit import studychat, sha, SCORE_FEATURES, PREFIX_FEATURES

SHA = "0f74f60c475df8c72cf653a5182c94909d8be53c15dd7f34f01391fb206f3d73"
SEEDS = (42, 43, 44)
CS = (.01, .1, 1., 10.)
COMPACT = ["position", "prior_turns", "prior_active_days", "recent_7d_turns",
           "days_since_last", "no_history"]
STYLE = ["position", "mean_prompt_words", "question_fraction", "debug_fraction",
         "code_fraction", "no_history"]
FEATURES = {"position": ["position"], "scores": SCORE_FEATURES,
            "engagement": COMPACT, "prompt_style": STYLE, "all_prefix": PREFIX_FEATURES,
            **{f"scores_plus_{k}": list(dict.fromkeys(SCORE_FEATURES + v))
               for k, v in (("engagement", COMPACT), ("prompt_style", STYLE),
                            ("all_prefix", PREFIX_FEATURES))}}
FAMILIES = {"position": ("position",), "score_only": ("scores",),
            "prefix_only": ("engagement", "prompt_style", "all_prefix"),
            "hybrid": ("scores_plus_engagement", "scores_plus_prompt_style", "scores_plus_all_prefix")}


def grouped_folds(d, n_splits, seed):
    """Stratify students by whether they have any positive assignment outcome."""
    groups = d.groupby("student", sort=True).y.max()
    if min(groups.value_counts().reindex([0,1], fill_value=0)) < n_splits:
        raise ValueError("Too few positive/negative students for stratified grouped CV")
    for i, j in StratifiedKFold(n_splits=n_splits, shuffle=True, random_state=seed).split(groups.index, groups):
        tr, va = groups.index[i], groups.index[j]
        a = np.flatnonzero(d.student.isin(tr))
        b = np.flatnonzero(d.student.isin(va))
        assert set(d.iloc[a].student).isdisjoint(d.iloc[b].student)
        assert d.iloc[a].y.nunique() == d.iloc[b].y.nunique() == 2
        yield a, b


def predict(tr, va, feature_set, c):
    cols = FEATURES[feature_set]
    model = make_pipeline(StandardScaler(), LogisticRegression(C=c, max_iter=2000, random_state=42))
    model.fit(tr[cols], tr.y)
    return model.predict_proba(va[cols])[:, 1]


def scores(y, p):
    return {"roc_auc": float(roc_auc_score(y,p)),
            "average_precision": float(average_precision_score(y,p)),
            "brier": float(brier_score_loss(y,p))}


def select(tr, options, folds):
    # Feature family and C decided using inner folds only. Deterministic tie
    # break: fewer inputs, stronger regularization, then name.
    candidates = []
    for feature in options:
        for c in CS:
            ap = [average_precision_score(tr.iloc[b].y, predict(tr.iloc[a], tr.iloc[b], feature, c))
                  for a,b in folds]
            candidates.append((float(np.mean(ap)), feature, c))
    value, feature, c = sorted(candidates, key=lambda r: (-r[0], len(FEATURES[r[1]]), r[2], r[1]))[0]
    return feature, c, value


def cv(d, seed):
    pred = {k: np.full(len(d), np.nan) for k in FAMILIES}
    pred.update({"previous_score_rule": np.full(len(d), np.nan),
                 "prevalence": np.full(len(d), np.nan)})
    per_fold = []
    for k, (a,b) in enumerate(grouped_folds(d, 3, seed)):
        tr, va = d.iloc[a], d.iloc[b]
        inner = list(grouped_folds(tr, 2, seed*10+k))
        info = {"fold": k+1, "train_students": tr.student.nunique(), "eval_students": va.student.nunique(),
                "eval_rows": len(va), "eval_positives": int(va.y.sum()),
                "eval_positive_students": va.loc[va.y.eq(1),"student"].nunique(),
                "selections": {}, "metrics": {}}
        for family, options in FAMILIES.items():
            f,c,inner_ap = select(tr, options, inner)
            p = predict(tr,va,f,c)
            pred[family][b] = p
            info["selections"][family] = {"features": f,"C":c,"inner_mean_ap":inner_ap}
        pred["previous_score_rule"][b] = 1 - va.latest.to_numpy()
        pred["prevalence"][b] = tr.y.mean()
        for name,p in pred.items():
            info["metrics"][name] = scores(va.y,p[b])
        per_fold.append(info)
    assert all(np.isfinite(p).all() for p in pred.values())
    summary = {}
    for name,p in pred.items():
        summary[name] = {"pooled_oof": scores(d.y,p),
                         "fold_mean": {m:float(np.mean([f["metrics"][name][m] for f in per_fold]))
                                       for m in ("roc_auc","average_precision","brier")}}
    return summary, per_fold, pred


def paired_bootstrap(d, p, draws=1000):
    # Fixed OOF predictions; student-cluster resampling, not refitting. These
    # intervals describe observed predictions, not full tuning uncertainty.
    codes = pd.factorize(d.student)[0]
    n = max(codes)+1
    y = d.y.to_numpy()
    rng = np.random.default_rng(42)
    delta = {k:[] for k in ("prefix_minus_position_ap", "hybrid_minus_scores_ap",
                           "prefix_minus_position_auc", "hybrid_minus_scores_auc")}
    for _ in range(draws):
        w = np.bincount(rng.integers(n,size=n), minlength=n)[codes]
        if w[y==1].sum()==0 or w[y==0].sum()==0:
            continue
        for name,left,right,metric in [
            ("prefix_minus_position_ap","prefix_only","position",average_precision_score),
            ("hybrid_minus_scores_ap","hybrid","score_only",average_precision_score),
            ("prefix_minus_position_auc","prefix_only","position",roc_auc_score),
            ("hybrid_minus_scores_auc","hybrid","score_only",roc_auc_score)]:
            delta[name].append(float(metric(y,p[left],sample_weight=w)-metric(y,p[right],sample_weight=w)))
    return {name: {"draws":len(vals),"ci95":np.quantile(vals,[.025,.975]).tolist()}
            for name,vals in delta.items()}


def run(archive, output):
    if sha(archive)!=SHA:
        raise ValueError("Archive does not match locked StudyChat version")
    d,audit=studychat(archive,allowed_parts=("train","validation"))
    assert set(d.part)=={"train","validation"}
    d=d.reset_index(drop=True)
    report = {"stage":"exploratory nested student-grouped development CV; calibration/holdout excluded",
              "source_sha256":SHA,"python":platform.python_version(),"sklearn":sklearn.__version__,
              "pandas":pd.__version__,"numpy":np.__version__,"audit":audit,
              "cohort":{"rows":len(d),"students":d.student.nunique(),"positives":int(d.y.sum()),
                        "positive_students":d.loc[d.y.eq(1),"student"].nunique(),
                        "prevalence":float(d.y.mean())},
              "features":FEATURES,"families":FAMILIES,"regularization_C":CS,
              "outer_folds":3,"inner_folds":2,"seeds":SEEDS,"repeats":[]}
    for seed in SEEDS:
        results,folds,p=cv(d,seed)
        repeat={"seed":seed,"results":results,"folds":folds}
        if seed==SEEDS[0]:
            repeat["paired_fixed_oof_cluster_bootstrap"]=paired_bootstrap(d,p)
        report["repeats"].append(repeat)
    report["limitations"]=[
        "Small number of positive students; nested CV is exploratory after previous data inspection, not independent confirmation.",
        "Target is assignment score below 80%; not correctness/mastery, course failure or dropout.",
        "The first target-topic prompt is not verified before submission; prior grade release chronology absent.",
        "Calibration and historical holdout excluded from new modeling; no threshold or deployment selected.",
        "Bootstrap intervals condition on fixed OOF predictions and do not capture full tuning or fold instability.",
        "No new CoMTA or OULAD scoring; no student-level records exported."]
    Path(output).write_text(json.dumps(report,indent=2)+"\n")


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive")
    parser.add_argument("output")
    args=parser.parse_args()
    run(args.archive,args.output)
