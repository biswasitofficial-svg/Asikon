from risk_optimize import *
from lightgbm import LGBMClassifier
from xgboost import XGBClassifier
with threadpool_limits(limits=3):
    data,features=engineered(*load(),28)
    tr,va,ho=[data[data.part==p] for p in ['train','validation','holdout']]
    cv=list(StratifiedGroupKFold(n_splits=3,shuffle=True,random_state=42).split(tr,tr.target,tr.id_student))
    r=json.load(open(ROOT/'risk_optimization_results.json'));w=r['windows']['28']; scores=w['cv_scores']; prev=w['ensemble_members']
    cand={'LGBM_15':(LGBMClassifier(n_estimators=160,num_leaves=15,learning_rate=.05,min_child_samples=30,n_jobs=3,verbosity=-1,force_col_wise=True,random_state=42),features),
          'LGBM_31':(LGBMClassifier(n_estimators=160,num_leaves=31,learning_rate=.05,min_child_samples=30,n_jobs=3,verbosity=-1,force_col_wise=True,random_state=42),features),
          'baseline_HGB':(HistGradientBoostingClassifier(max_leaf_nodes=15,random_state=42),BASE),
          'feature_only_HGB':(HistGradientBoostingClassifier(max_leaf_nodes=15,random_state=42),features),
          'XGB_3':(XGBClassifier(n_estimators=160,max_depth=3,learning_rate=.05,subsample=.85,colsample_bytree=.8,n_jobs=3,random_state=42),features),
          'XGB_5':(XGBClassifier(n_estimators=160,max_depth=5,learning_rate=.05,subsample=.85,colsample_bytree=.8,n_jobs=3,random_state=42),features)}
    oof={}; vp={};hp={}
    def calc_cv(n):
        if n in oof:return
        m,fs=cand[n];p=np.empty(len(tr))
        for i,j in cv:
            assert set(tr.iloc[i].id_student).isdisjoint(tr.iloc[j].id_student)
            model=clone(m).fit(tr.iloc[i][fs],tr.iloc[i].target);p[j]=model.predict_proba(tr.iloc[j][fs])[:,1]
        oof[n]=p
        print(n,float(average_precision_score(tr.target,p)),float(roc_auc_score(tr.target,p)),flush=True)
    def fit_model(n):
        if n in vp:return
        m,fs=cand[n];m=clone(m).fit(tr[fs],tr.target);vp[n]=m.predict_proba(va[fs])[:,1];hp[n]=m.predict_proba(ho[fs])[:,1]
    def metrics(n):
        ts=threshold(va.target,vp[n])
        return {'thresholds':ts,'validation':{k:measures(va.target,vp[n],t) for k,t in ts.items()},'historical_holdout':{k:measures(ho.target,hp[n],t) for k,t in ts.items()}}
    for n in ('LGBM_15','LGBM_31'):
        calc_cv(n);p=oof[n];scores[n]={'ap':float(average_precision_score(tr.target,p)),'auc':float(roc_auc_score(tr.target,p))}
        fit_model(n);w['metrics'][n]=metrics(n)
    top=sorted((n for n in scores if n not in ['baseline_HGB','ensemble']),key=lambda n:scores[n]['ap'],reverse=True)[:3]
    if set(top)!=set(prev):
        for n in top:calc_cv(n);fit_model(n)
        p=np.mean([oof[n] for n in top],axis=0);scores['ensemble']={'ap':float(average_precision_score(tr.target,p)),'auc':float(roc_auc_score(tr.target,p))}
        vp['ensemble']=np.mean([vp[n] for n in top],axis=0);hp['ensemble']=np.mean([hp[n] for n in top],axis=0);w['metrics']['ensemble']=metrics('ensemble')
    winner=max(scores,key=lambda n:scores[n]['ap'])
    if winner!=w['winner'] or (winner=='ensemble' and set(top)!=set(prev)):
        if winner not in hp:fit_model(winner)
        fit_model('baseline_HGB')
        w['bootstrap95']=paired_bootstrap(ho.target.to_numpy(),hp[winner],hp['baseline_HGB'],ho.id_student.to_numpy())
    w['winner']=winner;w['ensemble_members']=top
    r['missing_packages']=[]
    (ROOT/'risk_optimization_day28_full.json').write_text(json.dumps(r,indent=2)+'\n')
    print('COMPLETE',winner,top,w['metrics'][winner]['historical_holdout']['fixed_0.5'],w['bootstrap95'],flush=True)
