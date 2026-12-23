from pathlib import Path
import json
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.ticker import PercentFormatter
import numpy as np
R=Path(__file__).resolve().parent
old=R.parent/'split-60-20-20'
risk=json.load(open(R/'risk_optimization_final.json'))
seq=json.load(open(old/'sequence_results_60.json'))
trans=json.load(open(old/'sequence_deep_results_60.json'))
blue='#1F497D';green='#76923C';ink='#172C3D';muted='#3F5364';paper='#EEECE1';orange='#A65230';grid='#CFD7D3'
plt.rcParams.update({'font.family':'DejaVu Sans','axes.spines.top':False,'axes.spines.right':False,'axes.spines.left':False,'axes.spines.bottom':False,'xtick.color':ink,'ytick.color':muted,'figure.facecolor':paper,'axes.facecolor':paper})
f=plt.figure(figsize=(15.55,7.25),dpi=180)
f.text(.5,.952,'60% Training  •  20% Validation  •  20% Historical Testing  |  Student-wise split',ha='center',fontsize=14,color=blue,fontweight='bold')
def panel(pos,title,sub):
 a=f.add_axes(pos);a.set_title(title,loc='left',fontsize=15.5,fontweight='bold',color=blue,pad=25);a.text(0,1.045,sub,transform=a.transAxes,fontsize=10.5,color=muted);a.set_ylim(0,1.11);a.set_yticks([0,.25,.5,.75,1]);a.yaxis.set_major_formatter(PercentFormatter(1));a.grid(axis='y',color=grid,lw=.8,zorder=0);a.tick_params(length=0);return a
def group(a,base,new,cats,labels):
 x=np.arange(len(base));w=.34
 for shift,vs,c,lb in [(-w/2,base,blue,labels[0]),(w/2,new,green,labels[1])]:
  bars=a.bar(x+shift,vs,w,color=c,label=lb,zorder=2)
  a.bar_label(bars,labels=[f'{100*v:.1f}' for v in vs],padding=3,fontsize=11,fontweight='bold',color=ink)
 a.set_xticks(x,cats,fontsize=11);a.legend(loc='upper center',bbox_to_anchor=(.5,-.075),ncol=2,frameon=False,fontsize=10)
a=panel([.055,.37,.266,.45],'Early Risk Prediction','OULAD · Failure or withdrawal · ROC-AUC')
base=[];new=[];cis=[]
for day in ['14','28']:
 t=risk['windows'][day];b=t['metrics']['baseline_HGB']['historical_holdout']['fixed_0.5'];m=t['metrics'][t['winner']]['historical_holdout']['fixed_0.5']
 base.append(b['auc']);new.append(m['auc']);cis.append(t['bootstrap95']['delta_auc'])
group(a,base,new,['Day 14','Day 28'],['Base HGB','Optimized'])
a.text(.5,-.255,' / '.join(f'+{100*(n-b):.1f} pts' for b,n in zip(base,new)),transform=a.transAxes,ha='center',fontsize=13,fontweight='bold',color=blue)
a.text(.5,-.31,'95% CI: '+' / '.join(f'[{100*c[0]:+.1f}, {100*c[1]:+.1f}]' for c in cis),transform=a.transAxes,ha='center',fontsize=9.5,color=muted)
a=panel([.38,.37,.265,.45],'Assessment Performance','OULAD · Next score below 80% · ROC-AUC')
m=trans['models']['OULAD'];h=seq['models']['OULAD']['historical_holdout']['fixed_0.5']
v=[m[k]['historical_holdout']['OULAD']['auc'] for k in ['BKT fitted single-state proxy','DKT-LSTM proxy','dynamic-memory proxy','distance-attention proxy']]+[h['auc']]
b=a.bar(np.arange(5),v,.64,color=[blue]*4+[green],zorder=2);a.bar_label(b,labels=[f'{100*x:.1f}' for x in v],padding=3,fontsize=10,fontweight='bold',color=ink);a.set_xticks(range(5),['BKT*','DKT*','MEM*','ATTN*','HGB'],fontsize=10)
a.text(.5,-.16,'HGB accuracy: 76.4%',transform=a.transAxes,ha='center',fontsize=11,color=muted)
a.text(.5,-.255,'HGB vs DKT: +4.0 AUC pts',transform=a.transAxes,ha='center',fontsize=12,fontweight='bold',color=blue)
a=panel([.704,.37,.266,.45],'CoMTA External Evaluation','Next-response correctness · Evaluation only')
b=trans['CoMTA_same_subset_fixed_concept_BKT']
m=trans['models']['OULAD']
c=m['BKT fitted single-state proxy']['CoMTA_exploratory_evaluation']
d=m['LR sequence baseline']['CoMTA_exploratory_evaluation']
x=np.arange(3);w=.245
for shift,q,col,lab in [(-w,b,blue,'Fixed BKT'),(0,c,green,'OULAD BKT*'),(w,d,'#8494A9','OULAD LR')]:
 bars=a.bar(x+shift,[q['accuracy'],q['auc'],q['f1']],w,color=col,label=lab,zorder=2)
 a.bar_label(bars,labels=[f'{100*q[k]:.1f}' for k in ['accuracy','auc','f1']],padding=3,fontsize=8.8,fontweight='bold',color=ink)
a.set_xticks(x,['Accuracy','ROC-AUC','F1'],fontsize=10.5)
a.legend(loc='upper center',bbox_to_anchor=(.5,-.075),ncol=3,frameon=False,fontsize=8.5)
a.text(.5,-.255,'OULAD-only transfer',transform=a.transAxes,ha='center',fontsize=11.5,fontweight='bold',color=blue)
f.add_artist(plt.Line2D([.025,.975],[.195,.195],transform=f.transFigure,color=grid,lw=1.2))
f.text(.025,.15,'Day 28: 69.5% accuracy  |  False alerts: 736 → 592 (threshold 0.5)',fontsize=12.5,color=blue,fontweight='bold')
f.text(.025,.103,'* Score-sequence proxies, not validated concept mastery. CoMTA transfer is exploratory.',fontsize=11,color=muted)
f.text(.025,.055,'Historical test reused. Day 14/28 cohorts differ. Real-student validation pending.',fontsize=11,color=muted)
f.savefig(R/'ASIKON_FINAL_PPT_Matched_Data_Analysis.png',dpi=180,facecolor=paper)
