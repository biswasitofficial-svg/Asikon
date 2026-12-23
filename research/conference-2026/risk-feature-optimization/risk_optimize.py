"""Exploratory OULAD early risk optimization, frozen historical 60/20/20 student split.
No grade values or withdrawals as predictors; course eligibility only.
Model selection on grouped training CV; threshold on validation; holdout reused.
"""
import sys, json, hashlib, os
from pathlib import Path
from zipfile import ZipFile
import numpy as np, pandas as pd
from sklearn.base import clone
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.linear_model import LogisticRegression
from sklearn.ensemble import HistGradientBoostingClassifier, ExtraTreesClassifier, RandomForestClassifier
from sklearn.model_selection import StratifiedGroupKFold
from sklearn.metrics import roc_auc_score, average_precision_score, brier_score_loss
from threadpoolctl import threadpool_limits
ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT.parent/'split-60-20-20'))
sys.path.insert(0,str(ROOT/'deps'))
from early_risk_60 import KEY, TARGET, make_window
from optimize_sequence_risk_60 import partition,threshold,measures,HASHES
BASE=['clicks','active_days','sites','submitted','last_submission_day']
ARCH=Path(os.environ.get('ASIKON_OULAD_ARCHIVE', str(ROOT.parent.parent/'kt-private-data'/'open+university+learning+analytics+dataset.zip')))
def load():
    assert hashlib.file_digest(open(ARCH,'rb'),'sha256').hexdigest()==HASHES['OULAD']
    with ZipFile(ARCH) as z:
        def read(n,c):return pd.read_csv(z.open(n+'.csv'),usecols=c,na_values=['?'])
        students=read('studentInfo',KEY+['final_result','num_of_prev_attempts','studied_credits']).merge(read('studentRegistration',KEY+['date_registration','date_unregistration']),on=KEY,validate='one_to_one')
        students['part']=students.id_student.map(partition(students.id_student,'ASIKON-OULAD-v1:'))
        activity=read('studentVle',KEY+['date','sum_click','id_site'])
        vle=read('vle',KEY[:2]+['id_site','activity_type'])
        assessments=read('assessments',KEY[:2]+['id_assessment','assessment_type','date','weight']).rename(columns={'date':'due'})
        subs=read('studentAssessment',['id_student','id_assessment','date_submitted','is_banked']).merge(assessments,on='id_assessment',validate='many_to_one')
    return students,activity,vle,assessments,subs
def engineered(students,activity,vle,assessments,subs,day):
    d=make_window(students,activity,subs,day)
    d['registration_lead']=(-d.date_registration).clip(0,365)
    a=activity[activity.date.between(0,day-1)].copy()
    a=a.merge(vle,on=KEY[:2]+['id_site'],how='left',validate='many_to_one')
    daily=a.groupby(KEY+['date']).sum_click.sum().unstack(fill_value=0).reindex(columns=range(day),fill_value=0)
    values=daily.to_numpy()
    recent=values[:,-7:]; earlier=values[:,:-7]
    # Weekly trends, inactivity gaps, consistency without any future features.
    ds=pd.DataFrame(index=daily.index)
    ds['recent_clicks']=recent.sum(axis=1)
    ds['earlier_click_rate']=earlier.mean(axis=1)
    ds['recent_active_days']=(recent>0).sum(axis=1)
    ds['recent_to_previous_rate']=np.log1p(recent.mean(axis=1))-np.log1p(earlier.mean(axis=1))
    ds['daily_click_std']=np.log1p(values).std(axis=1)
    ds['daily_click_peak']=values.max(axis=1)
    ds['last_activity_day']=np.where(values>0,np.arange(day),-1).max(axis=1)
    ds['first_activity_day']=np.where(values>0,np.arange(day),day).min(axis=1)
    ds['inactivity_gap']=day-1-ds.last_activity_day
    ds['weekend_clicks']=values[:,[i for i in range(day) if i%7 in (5,6)]].sum(axis=1)
    # "Weekend" is relative day-of-course, not actual weekday; use explicit late-week label.
    ds=ds.rename(columns={'weekend_clicks':'relative_week_day_5_6_clicks'})
    d=d.join(ds,on=KEY)
    d['inactivity_gap']=d.inactivity_gap.fillna(day)
    d['first_activity_day']=d.first_activity_day.fillna(day)
    d['last_activity_day']=d.last_activity_day.fillna(-1)
    types=a.groupby(KEY+['activity_type']).sum_click.sum().unstack(fill_value=0).add_prefix('resource_')
    d=d.join(types,on=KEY)
    # Scheduled deadlines known beforehand, submitted evidence strictly before cutoff.
    due=assessments[(assessments.due>=0)&(assessments.due<day)&assessments.assessment_type.isin(['TMA','CMA'])]
    sched=due.groupby(KEY[:2]).agg(scheduled=('id_assessment','nunique'),scheduled_weight=('weight','sum'))
    d=d.join(sched,on=KEY[:2])
    s=subs[(subs.date_submitted>=0)&(subs.date_submitted<day)&subs.is_banked.eq(0)&subs.assessment_type.isin(['TMA','CMA'])].copy()
    s['on_time']=s.date_submitted.le(s.due).astype(int)
    s['completed_due']=s.due.lt(day).astype(int)
    s['overdue_days']=(s.date_submitted-s.due).clip(lower=0)
    sa=s.groupby(KEY).agg(on_time=('on_time','sum'),completed_due=('completed_due','sum'),mean_overdue_days=('overdue_days','mean'),submitted_weight=('weight','sum'))
    d=d.join(sa,on=KEY)
    d=d.fillna(0)
    d['outstanding_due']=(d.scheduled-d.completed_due).clip(lower=0)
    d['due_completion_ratio']=d.completed_due/(d.scheduled.clip(lower=1))
    d['no_activity']=(d.active_days==0).astype(int)
    d['clicks_per_active_day']=d.clicks/d.active_days.clip(lower=1)
    f=BASE+['num_of_prev_attempts','studied_credits','registration_lead']+list(ds.columns)+list(types.columns)+list(sched.columns)+list(sa.columns)+['outstanding_due','due_completion_ratio','no_activity','clicks_per_active_day']
    assert not set(f)&{'date_unregistration','final_result','target','id_student','score','part'}
    return d,f
def paired_bootstrap(y,p,q,g,n=1000):
    _,inv=np.unique(g,return_inverse=True)
    rng=np.random.default_rng(21); ng=inv.max()+1
    vals=[]
    for _ in range(n):
        w=np.bincount(rng.integers(0,ng,ng),minlength=ng)[inv]
        if not(w[y==1].sum() and w[y==0].sum()):continue
        au=roc_auc_score(y,p,sample_weight=w); base=roc_auc_score(y,q,sample_weight=w)
        ap=average_precision_score(y,p,sample_weight=w); bap=average_precision_score(y,q,sample_weight=w)
        vals.append([au,base,au-base,ap,bap,ap-bap])
    z=np.array(vals)
    return {k:[float(v) for v in np.percentile(z[:,i],[2.5,97.5])] for i,k in enumerate(['auc','baseline_auc','delta_auc','ap','baseline_ap','delta_ap'])}
def run():
    source=load()
    result={'protocol':'historical 60/20/20 student-group split; 3-fold training-only grouped CV, validation-only threshold, formerly used holdout; exploratory intervals','excluded_predictors':'post-cutoff events, final outcome, grades (release date unavailable), withdrawal date, student ID, demographics','windows':{},'missing_packages':[]}
    for day in map(int,os.environ.get('RISK_DAYS','14,28').split(',')):
        d,features=engineered(*source,day); print(day,len(d),len(features),'features',flush=True)
        tr,va,ho=[d[d.part==p] for p in ['train','validation','holdout']]
        assert not(set(tr.id_student)&set(va.id_student) or set(tr.id_student)&set(ho.id_student) or set(va.id_student)&set(ho.id_student))
        cv=list(StratifiedGroupKFold(n_splits=3,shuffle=True,random_state=42).split(tr,tr.target,tr.id_student))
        baseline=HistGradientBoostingClassifier(max_leaf_nodes=15,random_state=42)
        candidates={'baseline_HGB':(baseline,BASE),'feature_only_HGB':(clone(baseline),features),
        'LR':(make_pipeline(StandardScaler(),LogisticRegression(C=.1,max_iter=500)),features),
        'HGB_regularized':(HistGradientBoostingClassifier(max_leaf_nodes=15,max_iter=180,learning_rate=.06,l2_regularization=3,random_state=42),features),
        'HGB_complex':(HistGradientBoostingClassifier(max_leaf_nodes=31,max_iter=150,learning_rate=.06,l2_regularization=5,random_state=42),features),
        'RF':(RandomForestClassifier(n_estimators=100,max_depth=12,min_samples_leaf=15,n_jobs=3,random_state=42),features),
        'ExtraTrees':(ExtraTreesClassifier(n_estimators=100,max_depth=14,min_samples_leaf=15,n_jobs=3,random_state=42),features)}
        try:
            from xgboost import XGBClassifier
            for depth in [3,5]:
                candidates[f'XGB_{depth}']=(XGBClassifier(n_estimators=160,max_depth=depth,learning_rate=.05,subsample=.85,colsample_bytree=.8,n_jobs=3,random_state=42),features)
        except Exception as e:result['missing_packages'].append('xgboost: '+str(e))
        try:
            from lightgbm import LGBMClassifier
            for leaves in [15,31]:
                candidates[f'LGBM_{leaves}']=(LGBMClassifier(n_estimators=160,num_leaves=leaves,learning_rate=.05,min_child_samples=30,n_jobs=3,verbosity=-1,force_col_wise=True,random_state=42),features)
        except Exception as e:result['missing_packages'].append('lightgbm: '+str(e))
        oof={}; scores={}
        for name,(model,fs) in candidates.items():
            p=np.empty(len(tr))
            for i,j in cv:
                assert set(tr.iloc[i].id_student).isdisjoint(tr.iloc[j].id_student)
                m=clone(model).fit(tr.iloc[i][fs],tr.iloc[i].target)
                p[j]=m.predict_proba(tr.iloc[j][fs])[:,1]
            oof[name]=p; scores[name]={'ap':float(average_precision_score(tr.target,p)),'auc':float(roc_auc_score(tr.target,p))}
            print(day,name,scores[name],flush=True)
        top=sorted((n for n in candidates if n!='baseline_HGB'),key=lambda n:scores[n]['ap'],reverse=True)[:3]
        oof['ensemble']=np.mean([oof[n] for n in top],axis=0)
        scores['ensemble']={'ap':float(average_precision_score(tr.target,oof['ensemble'])),'auc':float(roc_auc_score(tr.target,oof['ensemble']))}
        winner=max(scores,key=lambda n:scores[n]['ap'])
        fitted={}
        # Report baseline, ablation, selected candidate; also all models for transparency.
        vp={};hp={}
        for n,(m,fs) in candidates.items():
            m=clone(m).fit(tr[fs],tr.target)
            vp[n]=m.predict_proba(va[fs])[:,1]; hp[n]=m.predict_proba(ho[fs])[:,1]
        vp['ensemble']=np.mean([vp[n] for n in top],axis=0);hp['ensemble']=np.mean([hp[n] for n in top],axis=0)
        for n in scores:
            ts=threshold(va.target,vp[n])
            fitted[n]={'thresholds':ts,'validation':{k:measures(va.target,vp[n],t) for k,t in ts.items()},'historical_holdout':{k:measures(ho.target,hp[n],t) for k,t in ts.items()}}
        ci=paired_bootstrap(ho.target.to_numpy(),hp[winner],hp['baseline_HGB'],ho.id_student.to_numpy())
        result['windows'][str(day)]={'features':features,'counts':{p:{'rows':len(g),'students':int(g.id_student.nunique()),'positives':int(g.target.sum())} for p,g in [('train',tr),('validation',va),('holdout',ho)]},'cv_scores':scores,'winner':winner,'ensemble_members':top,'metrics':fitted,'bootstrap95':ci}
        (ROOT/os.environ.get('RISK_OUTPUT','risk_optimization_results.json')).write_text(json.dumps(result,indent=2)+'\n')
        print('RESULT',day,winner,fitted[winner]['historical_holdout']['fixed_0.5'],ci,flush=True)
if __name__=='__main__':
    with threadpool_limits(limits=3):run()
