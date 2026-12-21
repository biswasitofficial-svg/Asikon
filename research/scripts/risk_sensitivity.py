"""Run with OULAD zip as argument. Prints only aggregated development results."""
import sys
import numpy as np
import pandas as pd
from temporal_calibration import cohort, split_domain, FEATURES, SEED, thresholds, HistGradientBoostingClassifier

def run(day,d):
    parts=[]
    for fit,cal,thr,test in split_domain(d):
        flags=[]
        for train in (fit,pd.concat([fit,cal])):
            m=HistGradientBoostingClassifier(max_leaf_nodes=7,random_state=SEED,early_stopping=False)
            m.fit(train[FEATURES],train.y)
            p=m.predict_proba(test[FEATURES])[:,1]
            q=m.predict_proba(thr[FEATURES])[:,1]
            t=thresholds(thr.y.to_numpy(),q,np.ones(len(q)))['recall75']
            if train is fit:
                flags.append(p>=.5)
            flags.append(p>=t)
        local=p>=t
        for code in test.code_module.unique():
            a=thr.code_module.eq(code).to_numpy()
            b=test.code_module.eq(code).to_numpy()
            if min(np.bincount(thr.y.to_numpy()[a],minlength=2))>=20:
                local[b]=p[b]>=thresholds(thr.y.to_numpy()[a],q[a],np.ones(a.sum()))['recall75']
        flags.append(local)
        y=test.y.to_numpy()
        parts.append(pd.DataFrame(np.column_stack([y,*[v for f in flags for v in (f*y,f*(1-y))]]),index=test.student))
    a=pd.concat(parts)
    assert len(a)==len(d) and a[0].sum()==d.y.sum()
    g=a.groupby(level=0).sum().to_numpy()
    rng=np.random.default_rng(SEED)
    def metrics(z):
        pos=z[...,0,None]
        tp,fp=z[...,1::2],z[...,2::2]
        return np.stack([tp/pos,tp/(tp+fp),2*tp/(pos+tp+fp)],axis=-1)
    b=np.concatenate([metrics(g[rng.integers(len(g),size=(25,len(g)))].sum(1)) for _ in range(80)])
    print(day,g.sum(0),metrics(g.sum(0)).round(4))
    for i,j in [(1,0),(2,1),(3,2),(3,1)]:
        print(i,j,np.quantile(b[:,i]-b[:,j],[.025,.975],axis=0).round(4))
    for module in sorted(d.code_module.unique()):
        # Align by enrollment using original row indices through grouped fold order
        codes=np.concatenate([test.code_module.to_numpy() for *_,test in split_domain(d)])
        rows=a.to_numpy()[codes==module]
        if rows[:,0].sum() and rows[:,3:5].sum():
            print(module,len(rows),rows[:,0].sum(),metrics(rows.sum(0))[[1,3]].round(3).tolist())
if __name__=='__main__':
    for day,d in cohort(sys.argv[1]):
        run(day,d)
