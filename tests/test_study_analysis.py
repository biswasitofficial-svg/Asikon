import json, subprocess, unittest
from pathlib import Path
import pandas as pd
from scripts.analyze_study import analyze
from scripts.score_early_support import score
ROOT=Path(__file__).resolve().parents[1]
class StudyAnalysisTests(unittest.TestCase):
    def test_all_studies_synthetic_metrics(self):
        frame=pd.DataFrame({
          "outcome":[0,1,0,1],"risk_probability":[.1,.8,.3,.7],
          "bkt_probability":[.2,.8,.4,.7],"running_probability":[.3,.7,.4,.6],
          "correct":[0,1,0,1],"dialogue_id":["d1","d1","d2","d2"],
          "criterion":["accuracy","accuracy","safety","safety"],"score":[2,1,2,2],
          "reviewer_id":["r1","r2","r1","r2"],"blind_pair_id":["p1","p1","p2","p2"],"blind_model_key":["A","B","A","B"],
          "offered":[0,0,1,1],"returned_7d":[0,0,1,0],"checkin_completed":[0,0,1,1]})
        result=analyze(frame)
        self.assertAlmostEqual(result["study_a"]["roc_auc"],1.0)
        self.assertEqual(result["study_b"]["clusters"],2)
        self.assertEqual(result["study_c"]["paired_reviews"],2)
        self.assertEqual(set(result["study_d"]),{"0","1"})
    def test_javascript_scorer_matches_python(self):
        artifact={"feature_order":["active_days","clicks"],"coefficients":[.2,-.1],"intercept":-.25,"scaler_mean":[3,5],"scaler_scale":[2,4]}
        features={"active_days":7,"clicks":9}
        expected=score(features,artifact)
        payload=json.dumps({"features":features,"artifact":artifact})
        js='import {scoreEarlySupport} from "./docs/lib/early-support-scorer.mjs"; const x='+payload+'; console.log(scoreEarlySupport(x.features,x.artifact));'
        actual=float(subprocess.check_output(["node","--input-type=module","-e",js],cwd=ROOT,text=True).strip())
        self.assertAlmostEqual(actual,expected,delta=1e-6)
if __name__=="__main__":unittest.main()
