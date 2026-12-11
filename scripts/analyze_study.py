"""Analyze consented pseudonymous exports; no raw identifiers or training."""
import argparse, json
from pathlib import Path
import numpy as np
import pandas as pd
from sklearn.metrics import roc_auc_score,brier_score_loss,recall_score,cohen_kappa_score
def auc(y,p):
 try:return float(roc_auc_score(y,p))
 except ValueError:return None
def bootstrap_auc(y,p,clusters=None,n=1000,seed=17):
 rng=np.random.default_rng(seed);y=np.asarray(y);p=np.asarray(p);out=[]
 if clusters is None:
  groups=np.arange(len(y));unique=groups
 else:groups=np.asarray(clusters);unique=np.unique(groups)
 for _ in range(n):
  chosen=rng.choice(unique,size=len(unique),replace=True)
  idx=np.concatenate([np.flatnonzero(groups==g) for g in chosen])
  value=auc(y[idx],p[idx])
  if value is not None:out.append(value)
 return [float(np.quantile(out,.025)),float(np.quantile(out,.975))] if out else [None,None]
def bootstrap_auc_difference(y,a,b,clusters,n=1000,seed=29):
 rng=np.random.default_rng(seed);y=np.asarray(y);a=np.asarray(a);b=np.asarray(b);groups=np.asarray(clusters);unique=np.unique(groups);values=[]
 for _ in range(n):
  chosen=rng.choice(unique,size=len(unique),replace=True);idx=np.concatenate([np.flatnonzero(groups==g) for g in chosen])
  aa,bb=auc(y[idx],a[idx]),auc(y[idx],b[idx])
  if aa is not None and bb is not None:values.append(aa-bb)
 return [float(np.quantile(values,.025)),float(np.quantile(values,.975))] if values else [None,None]
def analyze(frame):
 out={}
 if {"outcome","risk_probability"}<=set(frame):
  y=frame.outcome.astype(int);p=frame.risk_probability.astype(float)
  a={"n":len(frame),"events":int(y.sum()),"roc_auc":auc(y,p),"roc_auc_95_ci":bootstrap_auc(y,p),
     "brier":float(brier_score_loss(y,p)),"recall_at_0_5":float(recall_score(y,p>=.5,zero_division=0))}
  bins=pd.cut(p,bins=np.linspace(0,1,6),include_lowest=True)
  a["calibration"]=frame.assign(_bin=bins,_p=p,_y=y).groupby("_bin",observed=False).agg(predicted=("_p","mean"),observed=("_y","mean"),n=("_y","size")).reset_index().astype({"_bin":str}).to_dict("records")
  if "consented_subgroup" in frame:
   a["subgroups"]={str(k):{"n":len(g),"events":int(g.outcome.sum()),"roc_auc":auc(g.outcome,g.risk_probability)} for k,g in frame.groupby("consented_subgroup") if len(g)>=20 and g.outcome.nunique()==2}
  out["study_a"]=a
 if {"bkt_probability","running_probability","correct","dialogue_id"}<=set(frame):
  y=frame.correct.astype(int);b=frame.bkt_probability.astype(float);r=frame.running_probability.astype(float)
  out["study_b"]={"n":len(frame),"bkt_auc":auc(y,b),"running_rate_auc":auc(y,r),
   "bkt_auc_95_cluster_ci":bootstrap_auc(y,b,frame.dialogue_id),"running_auc_95_cluster_ci":bootstrap_auc(y,r,frame.dialogue_id),\n   "bkt_minus_running_auc_95_cluster_ci":bootstrap_auc_difference(y,b,r,frame.dialogue_id),
   "bkt_brier":float(brier_score_loss(y,b)),"running_rate_brier":float(brier_score_loss(y,r)),
   "clusters":int(frame.dialogue_id.nunique())}
 if {"criterion","score","reviewer_id","blind_pair_id","blind_model_key"}<=set(frame):
  paired=frame.pivot_table(index=["blind_pair_id","criterion"],columns="blind_model_key",values="score",aggfunc="mean")
  model_cols=list(paired.columns);comparison=None
  if len(model_cols)==2:
   diff=paired[model_cols[0]]-paired[model_cols[1]]
   comparison={"models":list(map(str,model_cols)),"paired_mean_difference":float(diff.mean()),"paired_n":int(diff.notna().sum())}
  agreement=None
  if frame.reviewer_id.nunique()>=2:
   raters=sorted(frame.reviewer_id.unique())[:2]
   subset=frame[frame.reviewer_id.isin(raters)].pivot_table(index=["blind_pair_id","blind_model_key","criterion"],columns="reviewer_id",values="score",aggfunc="mean").dropna()
   if len(subset) and len(subset.columns)==2:
    agreement=float(cohen_kappa_score(subset.iloc[:,0],subset.iloc[:,1],weights="quadratic"))
  out["study_c"]={"paired_reviews":int(frame.blind_pair_id.nunique()),"reviewers":int(frame.reviewer_id.nunique()),
   "mean_by_criterion":{str(k[0])+"|"+str(k[1]):float(v) for k,v in frame.groupby(["blind_model_key","criterion"]).score.mean().items()},
   "paired_model_comparison":comparison,"weighted_interrater_kappa":agreement}
 if {"offered","returned_7d","checkin_completed"}<=set(frame):
  out["study_d"]={str(k):{"n":int(len(g)),"return_within_7d":float(g.returned_7d.mean()),"checkin_completion":float(g.checkin_completed.mean())} for k,g in frame.groupby("offered")}
 return out
def main():
 parser=argparse.ArgumentParser();parser.add_argument("csv");parser.add_argument("--output");args=parser.parse_args()
 result=analyze(pd.read_csv(args.csv));text=json.dumps(result,indent=2,default=str)
 if args.output:Path(args.output).write_text(text+"\n")
 else:print(text)
if __name__=="__main__":main()
