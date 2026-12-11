"""Analyze consented, pseudonymous study exports. Synthetic data is used in tests."""
import argparse, json
from pathlib import Path
import numpy as np
import pandas as pd
from sklearn.metrics import roc_auc_score, brier_score_loss, recall_score
def auc(y,p):
    try:return float(roc_auc_score(y,p))
    except ValueError:return None
def analyze(frame):
    out={}
    if {"outcome","risk_probability"}<=set(frame):
        y=frame.outcome.astype(int);p=frame.risk_probability.astype(float)
        out["study_a"]={"n":len(frame),"roc_auc":auc(y,p),"brier":float(brier_score_loss(y,p)),
                        "recall_at_0_5":float(recall_score(y,p>=.5,zero_division=0))}
        bins=pd.cut(p,bins=np.linspace(0,1,6),include_lowest=True)
        out["study_a"]["calibration"]=frame.assign(_bin=bins,_p=p,_y=y).groupby("_bin",observed=False).agg(predicted=("_p","mean"),observed=("_y","mean"),n=("_y","size")).reset_index().astype({"_bin":str}).to_dict("records")
    if {"bkt_probability","running_probability","correct","dialogue_id"}<=set(frame):
        out["study_b"]={"n":len(frame),"bkt_auc":auc(frame.correct,frame.bkt_probability),
          "running_rate_auc":auc(frame.correct,frame.running_probability),
          "bkt_brier":float(brier_score_loss(frame.correct,frame.bkt_probability)),
          "running_rate_brier":float(brier_score_loss(frame.correct,frame.running_probability)),
          "clusters":int(frame.dialogue_id.nunique())}
    if {"criterion","score","reviewer_id","model_blind_id"}<=set(frame):
        out["study_c"]={"reviews":int(frame.model_blind_id.nunique()),"mean_by_criterion":frame.groupby("criterion").score.mean().to_dict(),
          "reviewers":int(frame.reviewer_id.nunique())}
    if {"offered","returned_7d","checkin_completed"}<=set(frame):
        out["study_d"]={str(k):{"n":int(len(g)),"return_within_7d":float(g.returned_7d.mean()),"checkin_completion":float(g.checkin_completed.mean())} for k,g in frame.groupby("offered")}
    return out
def main():
    parser=argparse.ArgumentParser();parser.add_argument("csv");parser.add_argument("--output");args=parser.parse_args()
    result=analyze(pd.read_csv(args.csv));text=json.dumps(result,indent=2)
    if args.output:Path(args.output).write_text(text+"\n")
    else:print(text)
if __name__=="__main__":main()
