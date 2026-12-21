"""Calibrate early final-outcome risk models on 2013 OULAD development only."""
import argparse
import json
import sys
from pathlib import Path
from zipfile import ZipFile
import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from src.risk import KEY, TARGET, build_window
from calibration_experiment import split_domain, calibrators, summary
from shared_experiment import thresholds, SEED

FEATURES=["clicks","active_days","sites","submitted","last_submission_day"]


def cohort(archive):
    with ZipFile(archive) as z:
        def read(n,cols):
            with z.open(n+".csv") as f:return pd.read_csv(f,usecols=cols,na_values=["?"])
        s=read("studentInfo",KEY+["final_result"])
        # Exclude any student in the earlier temporal 2014J test population.
        excluded=set(s.loc[s.code_presentation.eq("2014J"),"id_student"])
        s=s[s.code_presentation.isin(["2013B","2013J"]) & ~s.id_student.isin(excluded)]
        reg=read("studentRegistration",KEY+["date_registration","date_unregistration"])
        s=s.merge(reg,on=KEY,validate="one_to_one")
        with z.open("studentVle.csv") as f:
            a=pd.concat([x[x.code_presentation.isin(["2013B","2013J"]) & x.date.ge(0)&x.date.lt(28)
                           &~x.id_student.isin(excluded)] for x in pd.read_csv(f,usecols=KEY+["date","sum_click","id_site"],chunksize=500000)],ignore_index=True)
        t=read("studentAssessment",["id_student","id_assessment","date_submitted","is_banked"]).merge(
            read("assessments",KEY[:2]+["id_assessment"]),on="id_assessment",validate="many_to_one")
        t=t[t.code_presentation.isin(["2013B","2013J"])&~t.id_student.isin(excluded)]
    for day in (14,28):
        eligible=s[s.date_registration.le(0)&(s.date_unregistration.isna()|s.date_unregistration.ge(day))]
        d=build_window(eligible,a,t,day)
        d["student"]=d.id_student
        d["y"]=d.final_result.map(TARGET).astype(int)
        yield day,d


def run(archive,output):
    report={"stage":"2013 development-only five-fold student-grouped cross-fitting",
            "seed":SEED,"target":"final Fail or Withdrawn","features":FEATURES,
            "excluded":"all identities present in 2014J; all 2014 presentations","results":{}}
    for day,d in cohort(archive):
        dayresult={"students":d.student.nunique(),"enrollments":len(d),"positives":int(d.y.sum()),
                   "models":{},"folds":[]}
        preds={}
        for k,(fit,cal,thr,test) in enumerate(split_domain(d)):
            details={"fold":k+1,"segments":[dict(students=s.student.nunique(),rows=len(s),
                                               positives=int(s.y.sum())) for s in [fit,cal,thr,test]],"thresholds":{}}
            models={"LR":make_pipeline(StandardScaler(),LogisticRegression(max_iter=500)),
                    "HGB_leaf7":HistGradientBoostingClassifier(max_leaf_nodes=7,random_state=SEED)}
            for name,m in models.items():
                m.fit(fit[FEATURES],fit.y)
                cp,tp,hp=[m.predict_proba(x[FEATURES])[:,1] for x in [cal,thr,test]]
                for method,transform in calibrators(cp,cal.y.to_numpy()).items():
                    p=transform(hp); ts=thresholds(thr.y.to_numpy(),transform(tp),np.ones(len(thr)))
                    details["thresholds"].setdefault(name,{})[method]=ts
                    for policy,th in ts.items():
                        preds.setdefault((name,method,policy),[]).append((test.y.to_numpy(),p,p>=th))
            dayresult["folds"].append(details)
        for (name,method,policy),parts in preds.items():
            y,p,f=[np.concatenate(x) for x in zip(*parts)]
            assert len(y)==len(d)
            dayresult["models"].setdefault(name,{}).setdefault(method,{})[policy]=summary(y,p,f)
        report["results"][str(day)]=dayresult
    Path(output).write_text(json.dumps(report,separators=(",",":"))+"\n")


if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("archive");p.add_argument("output")
    a=p.parse_args();run(a.archive,a.output)
