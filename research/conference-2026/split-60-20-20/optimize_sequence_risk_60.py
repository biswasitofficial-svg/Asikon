"""Retrospective assignment-performance sequence proxy. Not concept-level KT.

Train only on StudyChat and OULAD under their respective licenses.
No CoMTA fitting or export of individual records. Same held-out students for
all models; report the historical holdout as reused, not independent.
"""
import argparse, hashlib, json
from pathlib import Path
from zipfile import ZipFile
import numpy as np
import pandas as pd
from scipy.optimize import minimize
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score, average_precision_score, accuracy_score, precision_score, recall_score, f1_score, brier_score_loss
KEY=['code_module','code_presentation','id_student']
PARTS=['train','validation','holdout']
def partition(ids,salt):
    ids=sorted(set(ids),key=lambda u:hashlib.sha256((salt+str(u)).encode()).digest())
    n=len(ids);cuts=[0,round(.6*n),round(.8*n),n]
    return {u:p for p,a,b in zip(PARTS,cuts,cuts[1:]) for u in ids[a:b]}

SEED=42
HASHES={'StudyChat':'0f74f60c475df8c72cf653a5182c94909d8be53c15dd7f34f01391fb206f3d73','OULAD':'f2ed1902616c1fe8d2824d872c0b7d2d72be435bf0124d077044fe4be2c6d3e4'}
LENGTH=7

def build_study(path):
    with ZipFile(path) as z:
        ids=set()
        for line in z.open('data.jsonl'):
            r=json.loads(line); ids.add((r['semester'],r['userId']))
        scores=pd.concat([pd.read_csv(z.open(f'scores/{s}_grades_released_normalized.csv')).assign(semester=s) for s in ['f24','s25']])
    matched=scores[[ (s,u) in ids for s,u in zip(scores.semester,scores.userId)]]
    assert len(matched)==matched.userId.nunique()==175
    split=partition(matched.userId,'ASIKON-v1:')
    rows=[]
    for r in matched.itertuples():
        values=np.array([getattr(r,f'a{k}') for k in range(1,8)],float)
        rows.append(('StudyChat',str(r.userId),split[r.userId],values))
    return rows

def build_oulad(path):
    with ZipFile(path) as z:
        def read(n): return pd.read_csv(z.open(n+'.csv'),na_values=['?'])
        students=read('studentInfo'); a=read('assessments'); s=read('studentAssessment')
    split=partition(students.id_student,'ASIKON-OULAD-v1:')
    a=a[a.assessment_type.isin(['TMA','CMA']) & a.date.notna()].copy().sort_values(KEY[:2]+['date','id_assessment'])
    tied=a[a.duplicated(KEY[:2]+['date'],keep=False)][KEY[:2]].drop_duplicates()
    a=a.merge(tied.assign(tied=True),on=KEY[:2],how='left');a=a[a.tied.isna()].copy()
    a['position']=a.groupby(KEY[:2]).cumcount()+1;a=a[a.position<=7]
    s=s[s.is_banked.eq(0)&s.score.notna()&s.date_submitted.notna()].merge(a,on='id_assessment',validate='many_to_one')
    assert not s.duplicated(KEY+['position']).any()
    rows=[]
    for k,g in s.groupby(KEY):
        v=np.full(LENGTH,np.nan); dates=np.full(LENGTH,np.nan)
        for r in g.itertuples():
            v[r.position-1]=r.score/100;dates[r.position-1]=r.date_submitted
        # Strictly chronological sequence: exclude out-of-order submissions, not arbitrary reordering.
        actual=dates[np.isfinite(dates)]
        if len(actual)>1 and not np.all(np.diff(actual)>0):continue
        rows.append(('OULAD',str(k[2]),split[k[2]],v))
    return rows

def sequences(rows):
    # Break at gaps. Predict only subsequent scores, never impute missing as failure.
    out=[]
    for domain,student,part,values in rows:
        if np.any((values[np.isfinite(values)]<0)|(values[np.isfinite(values)]>1)):raise ValueError('invalid score')
        for idx in np.split(np.arange(LENGTH),np.where(~np.isfinite(values))[0]):
            idx=idx[np.isfinite(values[idx])]
            if len(idx)<2:continue
            y=values[idx]
            out.append((domain,student,part,y))
    return out

from sklearn.ensemble import HistGradientBoostingClassifier, RandomForestClassifier, ExtraTreesClassifier
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.model_selection import StratifiedGroupKFold
from sklearn.metrics import balanced_accuracy_score, precision_recall_curve
from sklearn.base import clone

def features(v):
    n=len(v);age=np.arange(n)
    # No target score: only earlier observed assignment scores.
    return [n,*([float(t) for t in v[::-1]]+[np.nan]*(6-n)),v[-1],v.mean(),v.min(),v.max(),v.std(),v[-1]-v[0],np.mean(v<.8),float((v[-1]-v[0])/max(n-1,1)),np.average(v,weights=np.exp(age-n+1))]

def frame(rows):
    out=[]
    for d,s,p,seq in rows:
        for j in range(1,len(seq)):out.append([d,s,p,*(features(seq[:j])),int(seq[j]<.8)])
    return pd.DataFrame(out,columns=['domain','student','part']+[f'f{i}' for i in range(len(features(np.array([.8]))))]+['y'])
F=[f'f{i}' for i in range(len(features(np.array([.8]))))]
def inputs(q):return q[F].fillna(-1)
def measures(y,p,t):
    y=np.asarray(y);p=np.asarray(p);flag=p>=t
    return dict(n=len(y),low_score_cases=int(y.sum()),auc=float(roc_auc_score(y,p)) if len(set(y))>1 else None,
        ap=float(average_precision_score(y,p)),accuracy=float(accuracy_score(y,flag)),balanced_accuracy=float(balanced_accuracy_score(y,flag)),
        precision=float(precision_score(y,flag,zero_division=0)),recall=float(recall_score(y,flag,zero_division=0)),f1=float(f1_score(y,flag,zero_division=0)),
        brier=float(brier_score_loss(y,p)),flagged=int(flag.sum()),missed=int((y.astype(bool)&~flag).sum()),false_alerts=int((~y.astype(bool)&flag).sum()))
def threshold(y,p):
    precision,recall,t=precision_recall_curve(y,p);precision=precision[:-1];recall=recall[:-1]
    if not len(t):raise ValueError('No threshold')
    mask=np.flatnonzero(recall>=.75)
    chosen=max(mask,key=lambda i:(precision[i],t[i]))
    f=np.divide(2*precision*recall,precision+recall,out=np.zeros_like(precision),where=precision+recall>0)
    return {'fixed_0.5':.5,'recall75':float(t[chosen]),'max_f1':float(t[np.argmax(f)])}
def options():
    return {**{f'LR_C{c}_{w}':make_pipeline(StandardScaler(),LogisticRegression(C=c,class_weight=None if w=='raw' else 'balanced',max_iter=500,random_state=42)) for c in [.01,.1,1] for w in ('raw','balanced')},
    **{f'HGB_{leaf}_{w}':HistGradientBoostingClassifier(max_leaf_nodes=leaf,max_iter=100,learning_rate=.06,l2_regularization=2,min_samples_leaf=20,class_weight=None if w=='raw' else 'balanced',random_state=42) for leaf in [7,15] for w in ('raw','balanced')},
    'RF_balanced':RandomForestClassifier(n_estimators=150,max_depth=5,min_samples_leaf=8,class_weight='balanced',random_state=42,n_jobs=1),
    'ExtraTrees_balanced':ExtraTreesClassifier(n_estimators=150,max_depth=5,min_samples_leaf=8,class_weight='balanced',random_state=42,n_jobs=1)}
def getp(m,q):return m.predict_proba(inputs(q))[:,1]
def select_study(dev,candidates):
    folds=list(StratifiedGroupKFold(n_splits=3,shuffle=True,random_state=42).split(dev,dev.y,dev.student))
    scores={}
    for name,model in candidates.items():
        pp=np.empty(len(dev));complete=True
        for i,j in folds:
            tr,va=dev.iloc[i],dev.iloc[j]
            assert set(tr.student).isdisjoint(va.student)
            if tr.y.nunique()<2:complete=False;break
            m=clone(model).fit(inputs(tr),tr.y);pp[j]=getp(m,va)
        if complete:scores[name]={'ap':float(average_precision_score(dev.y,pp)),'auc':float(roc_auc_score(dev.y,pp))}
    return scores
def run(study,oulad,out):
    for d,p in [('StudyChat',study),('OULAD',oulad)]:
        with open(p,'rb') as f:assert hashlib.file_digest(f,'sha256').hexdigest()==HASHES[d]
    data=frame(sequences(build_study(study)+build_oulad(oulad)))
    assert data.groupby(['domain','student']).part.nunique().max()==1
    r={'endpoint':'observed next assessment score < 0.8; retrospective only; no concept mastery claim','scope':'60/20/20 hash-ranked student split; same historical 20% holdout identities as prior sequence trial; previous holdout already viewed. Model fitted on 60% only, thresholds selected on validation 20%.','source_sha256':HASHES,'seed':42,'models':{}}
    assert len(data[data.domain=='StudyChat'])==1050 and len(data[data.domain=='OULAD'])==36751
    for dom,d in data.groupby('domain'):
        print('training',dom,flush=True)
        tr=d[d.part=='train'];va=d[d.part=='validation'];ca=va;ho=d[d.part=='holdout']
        dev=tr.reset_index(drop=True);candidates=options()
        if dom=='StudyChat':
            scores=select_study(dev,candidates)
        else:
            scores={}
            for k,m in candidates.items():
                m.fit(inputs(tr),tr.y);p=getp(m,va)
                scores[k]={'ap':float(average_precision_score(va.y,p)),'auc':float(roc_auc_score(va.y,p))}
        # Prioritize rare-event discrimination on development, not raw accuracy.
        chosen=max(scores,key=lambda k:(scores[k]['ap'],scores[k]['auc']))
        m=clone(candidates[chosen]).fit(inputs(tr),tr.y)
        calibration_p=getp(m,ca);ts=threshold(ca.y,calibration_p);p=getp(m,ho)
        # Prior score-only monotone reference, using same calibration rule.
        ref_cal=1-ca.f1.to_numpy();ref_hold=1-ho.f1.to_numpy();refs=threshold(ca.y,ref_cal)
        r['models'][dom]=dict(chosen=chosen,development_scores=scores,thresholds=ts,validation_policy={k:measures(ca.y,calibration_p,v) for k,v in ts.items()},historical_holdout={k:measures(ho.y,p,v) for k,v in ts.items()},last_continuous_score_baseline={k:measures(ho.y,ref_hold,v) for k,v in refs.items()},counts={x:{'rows':len(g),'students':g.student.nunique(),'low_score_cases':int(g.y.sum())} for x,g in d.groupby('part')})
        Path(out).write_text(json.dumps(r,indent=2)+'\n')
    return r
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('study');p.add_argument('oulad');p.add_argument('out');a=p.parse_args();run(a.study,a.oulad,a.out)
