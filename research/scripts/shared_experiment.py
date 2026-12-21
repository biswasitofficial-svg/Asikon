"""Reproducible shared-score retrospective benchmark. No student rows exported."""
import argparse
import hashlib
import json
from pathlib import Path
from zipfile import ZipFile
import numpy as np
import pandas as pd
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.linear_model import LogisticRegression
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.metrics import (roc_auc_score, average_precision_score, accuracy_score, precision_score,
                             recall_score, f1_score, brier_score_loss, precision_recall_curve)
import sklearn

SEED=42
FEATURES=['previous','latest','mean','change','position']
PARTS=['train','validation','calibration','holdout']
KEY=['code_module','code_presentation','id_student']

def partition(ids,salt):
    ids=sorted(set(ids),key=lambda u:hashlib.sha256((salt+str(u)).encode()).digest())
    n=len(ids); cuts=[0,round(.5*n),round(.65*n),round(.8*n),n]
    return {u:p for p,a,b in zip(PARTS,cuts,cuts[1:]) for u in ids[a:b]}

def row(student,part,domain,i,previous,latest,target):
    a,b,c=np.clip([previous,latest,target],0,1)
    return [str(student),part,domain,a,b,(a+b)/2,b-a,i/7,int(c<.8)]

def studychat(path):
    with ZipFile(path) as z:
        ids=set()
        for line in z.open('data.jsonl'):
            r=json.loads(line); ids.add((r['semester'],r['userId']))
        scores=pd.concat([pd.read_csv(z.open(f'scores/{s}_grades_released_normalized.csv')).assign(semester=s) for s in ['f24','s25']])
    matched=scores[[ (s,u) in ids for s,u in zip(scores.semester,scores.userId)]]
    assert len(matched)==175 and matched.userId.nunique()==175
    split=partition(matched.userId,'ASIKON-v1:')
    rows=[]
    for r in matched.itertuples():
        for i in range(3,8):
            a,b,c=[getattr(r,f'a{k}') for k in range(i-2,i+1)]
            if np.isfinite([a,b,c]).all():
                rows.append(row(r.userId,split[r.userId],'StudyChat',i,a,b,c))
    return rows

def oulad(path):
    with ZipFile(path) as z:
        def read(n): return pd.read_csv(z.open(n+'.csv'),na_values=['?'])
        student=read('studentInfo'); a=read('assessments'); s=read('studentAssessment')
    split=partition(student.id_student,'ASIKON-OULAD-v1:')
    a=a[a.assessment_type.isin(['TMA','CMA'])].copy()
    a=a[a.date.notna()].sort_values(['code_module','code_presentation','date','id_assessment'])
    # Exclude entire schedules containing tied dates, to avoid arbitrary ordering.
    tied=a[a.duplicated(['code_module','code_presentation','date'],keep=False)][KEY[:2]].drop_duplicates()
    a=a.merge(tied.assign(tied=True),on=KEY[:2],how='left')
    a=a[a.tied.isna()].copy()
    a['position']=a.groupby(KEY[:2]).cumcount()+1
    a=a[a.position<=7]
    s=s[s.is_banked.eq(0)&s.score.notna()&s.date_submitted.notna()]
    s=s.merge(a,on='id_assessment',validate='many_to_one')
    assert not s.duplicated(KEY+['position']).any()
    rows=[]
    for k,g in s.groupby(KEY):
        rec={r.position:r for r in g.itertuples()}
        for i in range(3,8):
            if not all(j in rec for j in [i-2,i-1,i]): continue
            a,b,c=[rec[j] for j in [i-2,i-1,i]]
            if not (a.date<c.date and b.date<c.date and a.date_submitted<c.date_submitted and b.date_submitted<c.date_submitted): continue
            rows.append(row(k[2],split[k[2]],'OULAD',i,a.score/100,b.score/100,c.score/100))
    return rows

def weights(d):
    n=d.groupby('domain').domain.transform('size').to_numpy()
    return len(d)/(d.domain.nunique()*n)

def model_options():
    return {**{f'LR_C{c}':make_pipeline(StandardScaler(),LogisticRegression(C=c,max_iter=1000,random_state=SEED)) for c in [.1,1,10]},
            **{f'HGB_leaf{l}':HistGradientBoostingClassifier(max_leaf_nodes=l,random_state=SEED) for l in [7,15]}}

def fit(m,d):
    w=weights(d)
    if hasattr(m,'steps'):
        m.fit(d[FEATURES],d.y,standardscaler__sample_weight=w,logisticregression__sample_weight=w)
    else:
        m.fit(d[FEATURES],d.y,sample_weight=w)

def thresholds(y,p,w):
    pr,rec,t=precision_recall_curve(y,p,sample_weight=w)
    pr,rec=pr[:-1],rec[:-1]
    f=np.divide(2*pr*rec,pr+rec,out=np.zeros_like(pr),where=pr+rec>0)
    eligible=np.flatnonzero(rec>=.75)
    return {'fixed':.5,'max_f1':float(t[np.argmax(f)]),'recall75':float(t[max(eligible,key=lambda i:(pr[i],t[i]))])}

def measures(y,p,t,w=None):
    f=p>=t
    return dict(auc=roc_auc_score(y,p,sample_weight=w),
                average_precision=average_precision_score(y,p,sample_weight=w),
                accuracy=accuracy_score(y,f,sample_weight=w),
                precision=precision_score(y,f,zero_division=0,sample_weight=w),
                recall=recall_score(y,f,zero_division=0,sample_weight=w),
                f1=f1_score(y,f,zero_division=0,sample_weight=w),
                brier=brier_score_loss(y,p,sample_weight=w),
                flagged=int(f.sum()),false_alerts=int(((y==0)&f).sum()),missed=int(((y==1)&~f).sum()))

def bootstrap(d,p,t,other=None):
    rng=np.random.default_rng(SEED)
    y=d.y.to_numpy(); codes=pd.factorize(d.student)[0]; n=codes.max()+1; values=[]
    for _ in range(1000):
        w=np.bincount(rng.integers(n,size=n),minlength=n)[codes]
        if w[y==0].sum()==0 or w[y==1].sum()==0:continue
        auc=roc_auc_score(y,p,sample_weight=w)
        recall=recall_score(y,p>=t,sample_weight=w)
        diff=auc-roc_auc_score(y,other,sample_weight=w) if other is not None else 0
        values.append([auc,recall,diff])
    a=np.asarray(values)
    out={'draws':len(a),'auc_ci95':np.quantile(a[:,0],[.025,.975]).tolist(),'recall_ci95':np.quantile(a[:,1],[.025,.975]).tolist()}
    if other is not None:out['auc_delta_vs_local_ci95']=np.quantile(a[:,2],[.025,.975]).tolist()
    return out

def run(study,oulad_path,output,stage):
    d=pd.DataFrame(studychat(study)+oulad(oulad_path),columns=['student','part','domain']+FEATURES+['y'])
    assert d.groupby(['domain','student']).part.nunique().max()==1
    assert set(d.part)==set(PARTS)
    report={'seed':SEED,'sklearn':sklearn.__version__,'features':FEATURES,'endpoint':'observed next assignment score < 0.80','stage':stage,'counts':{},'models':{}}
    for (dom,part),g in d.groupby(['domain','part']):
        # Do not inspect holdout outcome counts during fitting.
        report['counts'].setdefault(dom,{})[part]={'students':g.student.nunique(),'rows':len(g)}
    models={}
    for name,domains in [('StudyChat',['StudyChat']),('OULAD',['OULAD']),('Combined',['StudyChat','OULAD'])]:
        q=d[d.domain.isin(domains)]
        tr=q[q.part.eq('train')]; va=q[q.part.eq('validation')]; ca=q[q.part.eq('calibration')]
        scores={}; candidates=model_options()
        for key,m in candidates.items():
            fit(m,tr)
            scores[key]=float(np.mean([roc_auc_score(g.y,m.predict_proba(g[FEATURES])[:,1]) for _,g in va.groupby('domain')]))
        winner=max(scores,key=scores.get); m=candidates[winner]
        ts=thresholds(ca.y.to_numpy(),m.predict_proba(ca[FEATURES])[:,1],weights(ca))
        report['models'][name]={'winner':winner,'validation_auc':scores,'thresholds':ts}
        models[name]=(m,ts)
    if stage=='development':
        Path(output).write_text(json.dumps(report,indent=2)+'\n')
        return
    freeze=json.loads(Path(stage).read_text())
    for name,m in report['models'].items():
        assert m==freeze['models'][name], 'Development selection changed'
    for dom,h in d[d.part.eq('holdout')].groupby('domain'):
        y=h.y.to_numpy()
        report['counts'][dom]['holdout']['positives']=int(y.sum())
        report['counts'][dom]['holdout']['prevalence']=float(y.mean())
        local=models[dom][0].predict_proba(h[FEATURES])[:,1]
        for name,(m,ts) in models.items():
            p=m.predict_proba(h[FEATURES])[:,1]
            r={k:measures(y,p,t) for k,t in ts.items()}
            r['uncertainty_max_f1']=bootstrap(h,p,ts['max_f1'],local if name=='Combined' else None)
            report['models'][name].setdefault('test',{})[dom]=r
        p=1-h.latest.to_numpy()
        training=d[d.domain.eq(dom)&d.part.eq('train')]
        prev=float(training.y.mean())
        report.setdefault('baselines',{})[dom]={'previous_score':measures(y,p,.2),'train_prevalence':measures(y,np.full(len(h),prev),.5)}
    report['stage']='locked historical holdout evaluation'
    Path(output).write_text(json.dumps(report,indent=2)+'\n')

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('studychat');p.add_argument('oulad');p.add_argument('output')
    p.add_argument('--stage',default='development',help='development or path to frozen development JSON')
    a=p.parse_args();run(a.studychat,a.oulad,a.output,a.stage)
