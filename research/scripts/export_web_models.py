"""Export saved OULAD classifiers for exact browser-side demo inference (no student records)."""
import gzip
import json
from pathlib import Path
import joblib
import numpy as np
import pandas as pd
ROOT = Path(__file__).resolve().parents[1]
FEATURES = ['clicks','active_days','sites','submitted','last_submission_day']
OUT = ROOT / 'web-demo' / 'assets'
OUT.mkdir(parents=True, exist_ok=True)

def load(window, name):
    return joblib.load(ROOT / 'models' / f'risk_{window}_{name}.joblib')

def rf_tree(estimator):
    t = estimator.tree_
    nodes = []
    for i, f in enumerate(t.feature):
        if f < 0:
            v = t.value[i,0]; nodes.append([float(v[1] / v.sum())])
        else:
            nodes.append([int(f),float(t.threshold[i]),int(t.children_left[i]),int(t.children_right[i])])
    return nodes

def xgb_tree(root):
    nodes = {}
    def visit(node):
        i = node['nodeid']
        if 'leaf' in node:
            nodes[i] = [node['leaf']]
        else:
            nodes[i] = [FEATURES.index(node['split']),node['split_condition'],node['yes'],node['no']]
            for child in node['children']: visit(child)
    visit(root)
    return [nodes.get(i) for i in range(max(nodes)+1)]

fixtures = []
rng = np.random.default_rng(37)
for window in (14,28):
    lr,rf,xgb = [load(window,name) for name in ('Logistic_Regression','Random_Forest','XGBoost')]
    scaler, estimator = lr.steps[0][1],lr.steps[1][1]
    booster = xgb.get_booster()
    base = float(json.loads(booster.save_config())['learner']['learner_model_param']['base_score'].strip('[]'))
    data = {'window':window,'features':FEATURES,'logistic':{'mean':scaler.mean_.tolist(),'scale':scaler.scale_.tolist(),'coef':estimator.coef_[0].tolist(),'intercept':float(estimator.intercept_[0])},'forest':[rf_tree(t) for t in rf.estimators_],'boost':{'base':base,'trees':[xgb_tree(json.loads(t)) for t in booster.get_dump(dump_format='json')]}}
    payload = json.dumps(data,separators=(',',':'),allow_nan=False).encode()
    (OUT / f'risk-{window}.json.gz').write_bytes(gzip.compress(payload,mtime=0))
    examples = [[0,0,0,0,-1],[48,6,8,1,12],[200,window,20,3,window-1],[10000,1,8,0,-1]]
    for _ in range(20):
        submitted = int(rng.integers(0,4))
        examples.append([int(rng.integers(0,500)),int(rng.integers(0,window+1)),int(rng.integers(0,40)),submitted,int(rng.integers(0,window)) if submitted else -1])
    inputs = pd.DataFrame(examples,columns=FEATURES)
    probs = [m.predict_proba(inputs)[:,1] for m in (lr,rf,xgb)]
    fixtures.extend({'window':window,'input':x,'expected':{key:float(p[i]) for key,p in zip(('logistic','forest','boost'),probs)}} for i,x in enumerate(examples))
    print(window, len(payload),(OUT / f'risk-{window}.json.gz').stat().st_size)
(ROOT.parent / 'tests' / 'web_model_fixtures.json').write_text(json.dumps(fixtures,indent=2)+'\n')
