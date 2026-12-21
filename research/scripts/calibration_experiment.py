"""Exploratory grouped cross-fitting on development data only; no final holdout use."""
import argparse
import json
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.isotonic import IsotonicRegression
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import log_loss
from sklearn.model_selection import StratifiedKFold, train_test_split

from shared_experiment import (FEATURES, SEED, studychat, oulad, model_options,
                               weights, thresholds, measures)

MODELS = {"StudyChat": ("LR_C10", ("StudyChat",), False),
          "OULAD": ("HGB_leaf7", ("OULAD",), False),
          "Combined": ("HGB_leaf15", ("StudyChat", "OULAD"), False),
          "StudyChat-balanced": ("LR_C10", ("StudyChat",), True)}
METHODS = ("raw", "sigmoid", "isotonic")


def split_domain(d):
    groups = d.groupby("student", sort=True).y.max()
    for fold, (inner, outer) in enumerate(StratifiedKFold(
            n_splits=5, shuffle=True, random_state=SEED).split(groups.index, groups)):
        ids = groups.index.to_numpy()
        labels = groups.to_numpy()
        a, b = train_test_split(inner, test_size=.4, stratify=labels[inner],
                               random_state=SEED+fold)
        c, t = train_test_split(b, test_size=.5, stratify=labels[b],
                               random_state=SEED+fold)
        segments = [set(ids[i]) for i in (a,c,t,outer)]
        assert sum(map(len,segments)) == len(set.union(*segments)) == len(ids)
        rows = [d[d.student.isin(s)].copy() for s in segments]
        if any(r.y.nunique()!=2 for r in rows):
            raise ValueError("Each segment must contain both outcome classes")
        yield rows


def fit_base(name, rows):
    config, domains, balanced = MODELS[name]
    train = pd.concat([rows[d][0] for d in domains], ignore_index=True)
    model = model_options()[config]
    w = weights(train)
    if balanced:
        counts = train.groupby("y").y.transform("size").to_numpy()
        w = w*len(train)/(2*counts)
    if hasattr(model, "steps"):
        model.fit(train[FEATURES],train.y,
                  standardscaler__sample_weight=w,logisticregression__sample_weight=w)
    else:
        model.fit(train[FEATURES],train.y,sample_weight=w)
    return model


def logits(p):
    p=np.clip(p,1e-6,1-1e-6)
    return np.log(p/(1-p)).reshape(-1,1)


def calibrators(p,y):
    sigmoid=LogisticRegression(C=1,max_iter=1000).fit(logits(p),y)
    # A negative slope would reverse the ranking; use the empirical prior instead.
    constant=float(np.mean(y))
    platt = (lambda q:np.full(len(q),constant)) if sigmoid.coef_[0,0]<0 else (
        lambda q:sigmoid.predict_proba(logits(q))[:,1])
    iso=IsotonicRegression(out_of_bounds="clip",y_min=0,y_max=1).fit(p,y)
    return {"raw":lambda q:q, "sigmoid":platt,"isotonic":iso.predict}


def summary(y,p,flag):
    # measures accepts a threshold, so compute probability metrics and replace
    # the thresholded metrics with actual fold-specific decisions.
    from sklearn.metrics import accuracy_score, precision_score, recall_score, f1_score
    out=measures(y,p,.5)
    out.update(accuracy=accuracy_score(y,flag),precision=precision_score(y,flag,zero_division=0),
               recall=recall_score(y,flag,zero_division=0),f1=f1_score(y,flag,zero_division=0),
               flagged=int(flag.sum()),false_alerts=int(((y==0)&flag).sum()),missed=int(((y==1)&~flag).sum()),
               log_loss=log_loss(y,np.clip(p,1e-6,1-1e-6)))
    bins=np.minimum((p*10).astype(int),9)
    reliability=[]
    for b in range(10):
        m=bins==b
        if m.any():
            reliability.append(dict(bin=b,count=int(m.sum()),mean_probability=float(p[m].mean()),
                                    observed_rate=float(y[m].mean())))
    out["ece10"]=sum(r["count"]*abs(r["mean_probability"]-r["observed_rate"]) for r in reliability)/len(y)
    out["reliability_bins"]=reliability
    return out


def run(study,oulad_path,output):
    d=pd.DataFrame(studychat(study)+oulad(oulad_path),columns=["student","part","domain"]+FEATURES+["y"])
    # Original held-out outcomes were already used by the previous experiment.
    # Discard those rows before all calibration, threshold and cross-fit operations.
    d=d[d.part.ne("holdout")].copy()
    assert not d.part.eq("holdout").any()
    by={dom:g for dom,g in d.groupby("domain")}
    folds={dom:list(split_domain(g)) for dom,g in by.items()}
    report={"stage":"exploratory development-only cross-fitting","folds":5,
            "endpoint":"next observed assignment score < 0.80","seed":SEED,
            "source_models":{name:dict(config=cfg,training_domains=list(dom),balanced=bal)
                             for name,(cfg,dom,bal) in MODELS.items()},
            "counts":{dom:dict(students=g.student.nunique(),rows=len(g),positives=int(g.y.sum()))
                      for dom,g in by.items()},"results":{},"fold_details":[]}
    pred={}
    for k in range(5):
        rows={dom:f[k] for dom,f in folds.items()}
        stats={"fold":k+1,"segments":{dom:[dict(students=s.student.nunique(),rows=len(s),positives=int(s.y.sum())) for s in seg] for dom,seg in rows.items()},"thresholds":{}}
        for name in MODELS:
            m=fit_base(name,rows)
            for dom,(_,c,t,h) in rows.items():
                cp,tp,hp=[m.predict_proba(x[FEATURES])[:,1] for x in (c,t,h)]
                for method,transform in calibrators(cp,c.y.to_numpy()).items():
                    q=transform(tp); p=transform(hp)
                    ts=thresholds(t.y.to_numpy(),q,np.ones(len(t)))
                    stats["thresholds"].setdefault(name,{}).setdefault(dom,{})[method]=ts
                    for policy,th in ts.items():
                        pred.setdefault((name,dom,method,policy),[]).append(
                            (h.y.to_numpy(),p,p>=th))
        report["fold_details"].append(stats)
    for (name,dom,method,policy),parts in pred.items():
        y,p,flag=[np.concatenate(a) for a in zip(*parts)]
        assert len(y)==len(by[dom])
        report["results"].setdefault(name,{}).setdefault(dom,{}).setdefault(method,{})[policy]=summary(y,p,flag)
    Path(output).write_text(json.dumps(report,separators=(",",":"))+"\n")


if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("studychat");p.add_argument("oulad");p.add_argument("output")
    a=p.parse_args();run(a.studychat,a.oulad,a.output)
