import pandas as pd
from pandas.testing import assert_frame_equal
from risk_optimize import engineered, KEY
students=pd.DataFrame([['AAA','2013J',1,'Pass',0,60,-10,float('nan'),'train'],['AAA','2013J',2,'Fail',1,60,-12,float('nan'),'validation']],columns=KEY+['final_result','num_of_prev_attempts','studied_credits','date_registration','date_unregistration','part'])
activity=pd.DataFrame([['AAA','2013J',1,1,2,3],['AAA','2013J',1,1,12,4]],columns=KEY+['id_site','date','sum_click'])
vle=pd.DataFrame([['AAA','2013J',1,'forumng']],columns=KEY[:2]+['id_site','activity_type'])
ass=pd.DataFrame([['AAA','2013J',10,'TMA',10,25],['AAA','2013J',11,'TMA',20,25]],columns=KEY[:2]+['id_assessment','assessment_type','due','weight'])
subs=pd.DataFrame([['AAA','2013J',1,10,9,0,'TMA',10,25]],columns=KEY+['id_assessment','date_submitted','is_banked','assessment_type','due','weight'])
a,f=engineered(students,activity,vle,ass,subs,14)
future_activity=pd.concat([activity,pd.DataFrame([['AAA','2013J',1,1,14,9999]],columns=activity.columns)],ignore_index=True)
future_sub=pd.concat([subs,pd.DataFrame([['AAA','2013J',1,11,14,0,'TMA',20,25]],columns=subs.columns)],ignore_index=True)
b,fb=engineered(students,future_activity,vle,ass,future_sub,14)
assert f==fb;assert_frame_equal(a[f],b[fb]);assert a.loc[a.id_student==2,'inactivity_gap'].iloc[0]==14
assert a.loc[a.id_student==1,'completed_due'].iloc[0]==1
print('PASS: later activity/submissions excluded; silent learner retained; due completion correct.')
