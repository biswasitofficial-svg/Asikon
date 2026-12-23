"""Student-wise 60/20/20 OULAD early final-outcome risk. Prior benchmark retained."""
import json,hashlib,argparse
from pathlib import Path
from zipfile import ZipFile
import numpy as np,pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.ensemble import RandomForestClassifier,HistGradientBoostingClassifier
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.metrics import roc_auc_score,average_precision_score
from optimize_sequence_risk_60 import partition,threshold,measures,HASHES
KEY=['code_module','code_presentation','id_student']
TARGET={'Fail':1,'Withdrawn':1,'Pass':0,'Distinction':0}
def make_window(students,activity,submissions,cutoff):
    co=students.loc[students.date_registration.le(0)&(students.date_unregistration.isna()|students.date_unregistration.ge(cutoff))].copy()
    co['target']=co.final_result.map(TARGET).astype(int)
    clicks=activity.loc[activity.date.ge(0)&activity.date.lt(cutoff)]
    summary=clicks.groupby(KEY).agg(clicks=('sum_click','sum'),active_days=('date','nunique'),sites=('id_site','nunique'))
    available=submissions.loc[submissions.date_submitted.ge(0)&submissions.date_submitted.lt(cutoff)&submissions.is_banked.eq(0)]
    subs=available.groupby(KEY).agg(submitted=('id_assessment','nunique'),last_submission_day=('date_submitted','max'))
    return co.join(summary,on=KEY).join(subs,on=KEY).fillna({'clicks':0,'active_days':0,'sites':0,'submitted':0,'last_submission_day':-1})
def run(archive,out):
    with open(archive,'rb') as f:assert hashlib.file_digest(f,'sha256').hexdigest()==HASHES['OULAD']
    with ZipFile(archive) as z:
        def read(n,cols): return pd.read_csv(z.open(n+'.csv'),usecols=cols,na_values=['?'])
        students=read('studentInfo',KEY+['final_result']).merge(read('studentRegistration',KEY+['date_registration','date_unregistration']),on=KEY,validate='one_to_one')
        part=partition(students.id_student,'ASIKON-OULAD-v1:');students['part']=students.id_student.map(part)
        activity=read('studentVle',KEY+['date','sum_click','id_site'])
        submissions=read('studentAssessment',['id_student','id_assessment','date_submitted','is_banked']).merge(read('assessments',KEY[:2]+['id_assessment']),on='id_assessment',validate='many_to_one')
    features=['clicks','active_days','sites','submitted','last_submission_day']
    report={'source_sha256':HASHES['OULAD'],'endpoint':'final Fail or Withdrawn; cutoff-specific eligibility, no post-cutoff clicks/submissions or grades','split':'global hash-ranked unique students 60/20/20; historical dataset reused, not independent test','global_students':pd.Series(part).value_counts().to_dict(),'features':features,'windows':{}}
    for day in [14,28]:
        print('risk day',day,flush=True);data=make_window(students,activity,submissions,day)
        tr=data[data.part=='train'];va=data[data.part=='validation'];ho=data[data.part=='holdout']
        assert not(set(tr.id_student)&set(va.id_student) or set(tr.id_student)&set(ho.id_student) or set(va.id_student)&set(ho.id_student))
        estimators={'LR':make_pipeline(StandardScaler(),LogisticRegression(max_iter=500)),'RF':RandomForestClassifier(n_estimators=150,min_samples_leaf=10,random_state=42,n_jobs=1),'HGB':HistGradientBoostingClassifier(max_leaf_nodes=15,random_state=42)}
        try:
            from xgboost import XGBClassifier
            estimators['XGBoost']=XGBClassifier(n_estimators=150,max_depth=4,random_state=42,n_jobs=1)
        except ImportError: report['xgboost_note']='xgboost not installed; previous historical run retained separately'
        results={}
        for name,m in estimators.items():
            m.fit(tr[features],tr.target);pv=m.predict_proba(va[features])[:,1];ph=m.predict_proba(ho[features])[:,1]
            ts=threshold(va.target,pv)
            results[name]={'validation':{k:measures(va.target,pv,t) for k,t in ts.items()},'historical_holdout':{k:measures(ho.target,ph,t) for k,t in ts.items()},'thresholds':ts}
        winner=max(results,key=lambda m:results[m]['validation']['fixed_0.5']['ap'])
        report['windows'][str(day)]={'chosen_by_validation_ap':winner,'counts':{x:{'rows':len(g),'students':int(g.id_student.nunique()),'positives':int(g.target.sum())} for x,g in data.groupby('part')},'models':results}
        Path(out).write_text(json.dumps(report,indent=2)+'\n')
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('archive');p.add_argument('out');a=p.parse_args();run(a.archive,a.out)
