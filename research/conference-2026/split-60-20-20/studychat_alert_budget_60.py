"""Validation-defined alert burden controls; no tuning on reused holdout."""
import argparse,json,hashlib
from pathlib import Path
import numpy as np
from optimize_sequence_risk_60 import HASHES,build_study,sequences,frame,options,inputs,getp,measures
p=argparse.ArgumentParser();p.add_argument('studychat');p.add_argument('out');a=p.parse_args()
with open(a.studychat,'rb') as f:assert hashlib.file_digest(f,'sha256').hexdigest()==HASHES['StudyChat']
d=frame(sequences(build_study(a.studychat)));tr=d[d.part=='train'];v=d[d.part=='validation'];h=d[d.part=='holdout'];assert set(tr.student).isdisjoint(v.student) and set(tr.student).isdisjoint(h.student) and set(v.student).isdisjoint(h.student)
model=options()['LR_C0.01_balanced'].fit(inputs(tr),tr.y)
pv=getp(model,v);ph=getp(model,h)
out={'model':'frozen LR_C0.01_balanced','scope':'60/20/20, threshold determined from validation scores and labels only; historical holdout reused','validation_cases':int(v.y.sum()),'historic_holdout_cases':int(h.y.sum()),'policies':{}}
# Validation alert-budget threshold; test rate may vary under shift.
for budget in [.05,.10,.20]:
    threshold=float(np.quantile(pv,1-budget,method='higher'))
    out['policies'][str(budget)]={'threshold':threshold,'validation':measures(v.y,pv,threshold),'historical_holdout':measures(h.y,ph,threshold)}
qualified=[]
for t in sorted(set(pv)):
    r=measures(v.y,pv,t)
    if r['precision']>=.3 and r['recall']>=.5 and r['flagged']<=.2*len(v):qualified.append((r['precision'],r['recall'],t))
if qualified:
    t=max(qualified)[2];out['proposed_gate']={'status':'met_validation_gate','threshold':t,'validation':measures(v.y,pv,t),'historical_holdout':measures(h.y,ph,t)}
else:out['proposed_gate']={'status':'no validation threshold meets example precision >=30%, recall >=50%, <=20% alerts; abstain from automatic risk labels'}
Path(a.out).write_text(json.dumps(out,indent=2)+'\n')
