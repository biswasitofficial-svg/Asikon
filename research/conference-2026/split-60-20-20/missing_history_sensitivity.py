"""Recover labelled OULAD rows with missing earlier observations without fabricating labels.
Preserve the same student partitions. Retrospective score ordering, not grade release timing."""
from pathlib import Path
from zipfile import ZipFile
import argparse,json,hashlib
import numpy as np,pandas as pd
from sklearn.ensemble import HistGradientBoostingClassifier
from optimize_sequence_risk_60 import partition, features, measures, HASHES, KEY

def run(path,out):
    with open(path,'rb') as f:assert hashlib.file_digest(f,'sha256').hexdigest()==HASHES['OULAD']
    with ZipFile(path) as z:
        def read(n):return pd.read_csv(z.open(n+'.csv'),na_values=['?'])
        students=read('studentInfo');a=read('assessments');s=read('studentAssessment')
    split=partition(students.id_student,'ASIKON-OULAD-v1:')
    a=a[a.assessment_type.isin(['TMA','CMA'])&a.date.notna()].sort_values(KEY[:2]+['date','id_assessment'])
    tied=a[a.duplicated(KEY[:2]+['date'],keep=False)][KEY[:2]].drop_duplicates()
    a=a.merge(tied.assign(tied=True),on=KEY[:2],how='left');a=a[a.tied.isna()].copy()
    a['position']=a.groupby(KEY[:2]).cumcount()+1;a=a[a.position<=7]
    joined=s.merge(a,on='id_assessment',validate='many_to_one')
    invalid=(joined.is_banked.ne(0)|joined.score.isna()|joined.date_submitted.isna())
    invalid_rows=int(invalid.sum()); joined=joined[~invalid]
    assert not joined.duplicated(KEY+['position']).any()
    strict=[];expanded=[];abstained={p:0 for p in ['train','validation','holdout']}
    for k,g in joined.groupby(KEY):
        rec={r.position:(r.score/100,r.date_submitted) for r in g.itertuples()}
        part=split[k[2]]; actual=[rec[i][1] for i in sorted(rec)]
        chron=all(x<y for x,y in zip(actual,actual[1:]))
        for pos,(target,date) in sorted(rec.items()):
            prior=[rec[j][0] for j in sorted(rec) if j<pos and rec[j][1]<date]
            if not prior:
                if pos>1:abstained[part]+=1
                continue
            assert 0<=target<=1 and all(0<=v<=1 for v in prior)
            original=[]
            if chron:
                for j in range(pos-1,0,-1):
                    if j not in rec:break
                    original.insert(0,rec[j][0])
            # include only strictly earlier date and scheduled position; no missing score labels or future observations
            expanded.append([part,str(k[2]),bool(original),int(target<.8),*features(np.array(prior)),pos-1-len(prior),pos])
            if original:strict.append([part,str(k[2]),True,int(target<.8),*features(np.array(original)),pos-1-len(original),pos])
    f=[f'f{i}' for i in range(len(features(np.array([.8]))))]+['missing_previous','position']
    columns=['part','student','original','y']+f
    aa=pd.DataFrame(strict,columns=columns);bb=pd.DataFrame(expanded,columns=columns)
    counts={}
    for p in ['train','validation','holdout']:
        counts[p]={'strict':int((aa.part==p).sum()),'expanded':int((bb.part==p).sum()),'recovered':int(((bb.part==p)&~bb.original).sum()),'insufficient_previous_score':abstained[p]}
    assert sum(x['strict'] for x in counts.values())==36751
    assert counts['holdout']['strict']==7498
    model=HistGradientBoostingClassifier(max_leaf_nodes=15,max_iter=100,learning_rate=.06,l2_regularization=2,min_samples_leaf=20,random_state=42)
    model.fit(bb[bb.part=='train'][f],bb[bb.part=='train'].y)
    def eval(d):
        return measures(d.y,model.predict_proba(d[f])[:,1],.5) if len(d) else None
    h=bb[bb.part=='holdout']
    result={'scope':'60/20/20 same student partitions; recovered rows have observed target and at least one earlier observed score; no label imputation; historic holdout reused','tied_schedule_groups_excluded':len(tied),'ineligible_banked_or_missing_score_or_date_rows':invalid_rows,'counts':counts,'expanded_model':{'validation':eval(bb[bb.part=='validation']),'all_historical_holdout':eval(h),'original_common_subset':eval(h[h.original]),'newly_recovered_subset':eval(h[~h.original])}}
    Path(out).write_text(json.dumps(result,indent=2)+'\n')
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('archive');p.add_argument('out');a=p.parse_args();run(a.archive,a.out)
