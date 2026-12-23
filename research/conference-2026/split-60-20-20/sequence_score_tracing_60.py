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
from optimize_sequence_risk_60 import partition, KEY, PARTS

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
            y=(values[idx]>=.8).astype(int)
            out.append((domain,student,part,y))
    return out

def examples(rows):
    h=np.zeros((sum(len(r[3])-1 for r in rows),LENGTH-1),dtype=np.int64)
    y=[]; domain=[];student=[];part=[];n=[];i=0
    for d,s,p,seq in rows:
        for j in range(1,len(seq)):
            h[i,:j]=seq[:j]+1
            y.append(seq[j]);domain.append(d);student.append(s);part.append(p);n.append(j);i+=1
    return dict(h=h,y=np.array(y),domain=np.array(domain),student=np.array(student),part=np.array(part),length=np.array(n))

def sub(x,mask):return {k:v[mask] for k,v in x.items()}
def weight(x):
    ds=x['domain'];domains=sorted(set(ds));return np.select([ds==d for d in domains],[len(ds)/(len(domains)*(ds==d).sum()) for d in domains])

def bkt(h,par):
    p=np.full(len(h),par[0]);learn,guess,slip=par[1:]
    for j in range(h.shape[1]):
        observed=h[:,j]>0;correct=h[:,j]==2
        pr=p*(1-slip)+(1-p)*guess
        post=np.where(correct,p*(1-slip)/pr,p*slip/(1-pr))
        p=np.where(observed,post+(1-post)*learn,p)
    return p*(1-slip)+(1-p)*guess

def bkt_fit(x,w):
    def loss(par):
        probability=np.clip(bkt(x['h'],par),1e-7,1-1e-7)
        return -np.average(x['y']*np.log(probability)+(1-x['y'])*np.log1p(-probability),weights=w)
    r=minimize(loss,[.3,.1,.2,.1],method='L-BFGS-B',bounds=[(.01,.98),(.001,.8),(.01,.49),(.01,.49)])
    if not r.success:raise RuntimeError(r.message)
    return r.x

def features(h):
    return np.concatenate([(h==1).astype(float),(h==2).astype(float)],axis=1)

def metric(y,p):
    pred=p>=.5
    return dict(n=len(y),positive=int(y.sum()),auc=float(roc_auc_score(y,p)) if len(set(y))>1 else None,
                ap=float(average_precision_score(y,p)),accuracy=float(accuracy_score(y,pred)),
                precision=float(precision_score(y,pred,zero_division=0)),recall=float(recall_score(y,pred,zero_division=0)),
                f1=float(f1_score(y,pred,zero_division=0)),low_score_recall=float(recall_score(1-y,~pred,zero_division=0)),low_score_ap=float(average_precision_score(1-y,1-p)),brier=float(brier_score_loss(y,p)))

def by_domain(x,p):
    return {d:metric(x['y'][x['domain']==d],p[x['domain']==d]) for d in sorted(set(x['domain']))}

def neural_options():
    import torch
    from torch import nn
    class SequenceModel(nn.Module):
        def __init__(self,kind):
            super().__init__(); self.kind=kind; w=16
            self.embed=nn.Embedding(3,w,padding_idx=0)
            self.rnn=nn.LSTM(w,w,batch_first=True)
            self.key=nn.Linear(w,w);self.val=nn.Linear(w,w);self.pos=nn.Embedding(LENGTH,w)
            self.query=nn.Parameter(torch.zeros(w));self.decay=nn.Parameter(torch.tensor(0.))
            # Simplified memory variant: shared concept-free slots, learned read/write gates.
            self.keys=nn.Parameter(torch.randn(4,w)*.1);self.init_mem=nn.Parameter(torch.zeros(4,w))
            self.erase=nn.Linear(w,w);self.add=nn.Linear(w,w)
            self.out=nn.Linear(w,1)
        def forward(self,h):
            x=self.embed(h);mask=h>0;end=mask.sum(dim=1)-1
            if self.kind=='DKT-LSTM proxy':
                z=self.rnn(x)[0][torch.arange(len(h)),end]
            elif self.kind=='distance-attention proxy':
                distance=end[:,None]-torch.arange(h.shape[1])[None,:]
                k=self.key(x+self.pos(torch.arange(h.shape[1]))); logits=(k*self.query).sum(-1)/16**.5-torch.nn.functional.softplus(self.decay)*distance
                z=(logits.masked_fill(~mask,-1e9).softmax(-1).unsqueeze(-1)*self.val(x)).sum(1)
            else:
                mem=self.init_mem.unsqueeze(0).expand(len(h),-1,-1)
                for t in range(h.shape[1]):
                    xt=x[:,t]; a=(xt@self.keys.T/16**.5).softmax(-1).unsqueeze(-1);a=a*mask[:,t,None,None]
                    e=self.erase(xt).sigmoid().unsqueeze(1);v=self.add(xt).tanh().unsqueeze(1)
                    mem=mem*(1-a*e)+a*v
                z=mem.mean(1)
            return self.out(z).squeeze(-1)
    return torch, SequenceModel

def fit_neural(train,val,kind,w):
    torch,Model=neural_options();torch.set_num_threads(1);torch.manual_seed(SEED)
    x=torch.tensor(train['h']);y=torch.tensor(train['y'],dtype=torch.float32);ww=torch.tensor(w,dtype=torch.float32)
    vx=torch.tensor(val['h']);model=Model(kind);opt=torch.optim.AdamW(model.parameters(),lr=.003,weight_decay=.01)
    best=None;best_loss=float('inf');chosen=0
    for epoch in range(20):
        model.train()
        for b in torch.randperm(len(x)).split(512):
            opt.zero_grad();loss=(torch.nn.functional.binary_cross_entropy_with_logits(model(x[b]),y[b],reduction='none')*ww[b]).mean();loss.backward();opt.step()
        model.eval()
        with torch.no_grad(): vp=model(vx).sigmoid().numpy()
        vl=np.mean([np.mean((vp[val['domain']==d]-val['y'][val['domain']==d])**2) for d in set(val['domain'])])
        if vl<best_loss-1e-7:best_loss=vl;best={k:v.detach().clone() for k,v in model.state_dict().items()};chosen=epoch+1
    model.load_state_dict(best);model.eval()
    def predict(h):
        with torch.no_grad():return model(torch.tensor(h)).sigmoid().numpy()
    return predict,chosen

def run(study,oulad,output,deep,comta=None):
    for d,p in [('StudyChat',study),('OULAD',oulad)]:
        with open(p,'rb') as f:assert hashlib.file_digest(f,'sha256').hexdigest()==HASHES[d]
    x=examples(sequences(build_study(study)+build_oulad(oulad)))
    assert pd.DataFrame({'d':x['domain'],'s':x['student'],'p':x['part']}).groupby(['d','s']).p.nunique().max()==1
    report={'endpoint':'next observed assignment score >=80%; retrospective ordinal score proxy, not correctness or mastery','split':'60/20/20 hashed student partitions, historical 20% holdouts reused; no independent confirmation','source_sha256':HASHES,'seed':SEED,'counts':{},'models':{}}
    for d in sorted(set(x['domain'])):
        report['counts'][d]={p:dict(students=len(set(x['student'][(x['domain']==d)&(x['part']==p)])),rows=int(((x['domain']==d)&(x['part']==p)).sum())) for p in PARTS}
    held=sub(x,x['part']=='holdout')
    ext=None
    if comta:
        import sys
        sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
        from src.kt import load, OFFICIAL_HASH, trace, FIXED_BKT
        with open(comta,'rb') as f:assert hashlib.file_digest(f,'sha256').hexdigest()==OFFICIAL_HASH
        dialogues,_=load(comta)
        rows=[('CoMTA',str(i),'evaluation',np.array([e[2] for e in events],dtype=int)) for i,events in dialogues if len(events)>1]
        # Last six prior labels only; no concept equivalence claimed. No training on these rows.
        hh=[]; yy=[]
        for _,_,_,y in rows:
            for j in range(1,len(y)):
                z=np.zeros(LENGTH-1,dtype=np.int64); prior=y[max(0,j-LENGTH+1):j]+1;z[:len(prior)]=prior
                hh.append(z);yy.append(y[j])
        ext=(np.array(hh),np.array(yy))
        report['external_scope']='CoMTA evaluation-only binary history transfer; score>=80 and turn correctness differ. Not validation of common mastery target.'
        fixed_p=[];fixed_y=[]
        for _, events in dialogues:
            for j,(event,(prob,_)) in enumerate(zip(events,trace(events,FIXED_BKT))):
                if j>0:fixed_p.append(prob);fixed_y.append(event[2])
        assert np.array_equal(np.array(fixed_y),ext[1])
        report['CoMTA_same_subset_fixed_concept_BKT']=metric(ext[1],np.array(fixed_p))
        report['CoMTA_same_subset_constant_0_5']=metric(ext[1],np.full(len(ext[1]),.5))
    for name,domains in [('StudyChat',['StudyChat']),('OULAD',['OULAD']),('Combined',['StudyChat','OULAD'])]:
        print('training',name,flush=True)
        tr=sub(x,(x['part']=='train')&np.isin(x['domain'],domains));va=sub(x,(x['part']=='validation')&np.isin(x['domain'],domains));w=weight(tr)
        prev=float(np.average(tr['y'],weights=w));par=bkt_fit(tr,w);lr=LogisticRegression(C=1,max_iter=500,random_state=SEED).fit(features(tr['h']),tr['y'],sample_weight=w)
        models={'BKT fitted single-state proxy':(lambda h:bkt(h,par),{'parameters':par.tolist()}),'LR sequence baseline':(lambda h:lr.predict_proba(features(h))[:,1],{}),'train-prevalence baseline':(lambda h:np.full(len(h),prev),{}),'last-observation baseline':(lambda h:np.where(h[np.arange(len(h)),(h>0).sum(1)-1]==2,.75,.25),{})}
        if deep:
            for kind in ('DKT-LSTM proxy','dynamic-memory proxy','distance-attention proxy'):
                pred,epochs=fit_neural(tr,va,kind,w); models[kind]=(pred,{'selected_epoch':epochs})
        report['models'][name]={}
        for kind,(predict,meta) in models.items():
            report['models'][name][kind]={'details':meta,'validation':by_domain(va,predict(va['h'])),'historical_holdout':by_domain(held,predict(held['h']))}
            if ext is not None:report['models'][name][kind]['CoMTA_exploratory_evaluation']=metric(ext[1],predict(ext[0]))
        Path(output).write_text(json.dumps(report,indent=2)+'\n')
    return report
if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('studychat');p.add_argument('oulad');p.add_argument('output');p.add_argument('--deep',action='store_true')
    p.add_argument('--comta',type=Path);a=p.parse_args();run(a.studychat,a.oulad,a.output,a.deep,a.comta)
