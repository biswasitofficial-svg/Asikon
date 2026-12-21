import unittest
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"scripts"))
import numpy as np
import pandas as pd
from calibration_experiment import split_domain, calibrators, summary
from shared_experiment import thresholds


class CalibrationTests(unittest.TestCase):
    def test_groups_are_disjoint_and_outer_coverage_is_exact(self):
        frame=pd.DataFrame([(str(i),i%2) for i in range(100) for _ in range(2)],
                           columns=["student","y"])
        seen=[]
        for parts in split_domain(frame):
            ids=[set(p.student) for p in parts]
            self.assertEqual(sum(map(len,ids)), len(set.union(*ids)))
            self.assertEqual(set.union(*ids),set(frame.student))
            seen.extend(ids[-1])
        self.assertEqual(len(seen),len(set(seen)))
        self.assertEqual(set(seen),set(frame.student))

    def test_calibrators_are_bounded_monotonic(self):
        p=np.linspace(.01,.99,100); y=(p>.6).astype(int)
        for f in calibrators(p,y).values():
            output=f(p)
            self.assertTrue(np.all(np.diff(output)>=-1e-10))
            self.assertTrue(np.all((output>=0)&(output<=1)))

    def test_negative_sigmoid_falls_back_to_prevalence(self):
        p=np.linspace(.01,.99,100); y=(p<.4).astype(int)
        self.assertTrue(np.allclose(calibrators(p,y)["sigmoid"](p),y.mean()))

    def test_recall_threshold_and_actual_fold_flags(self):
        y=np.array([0,1,1,0,1,1]);p=np.array([.1,.2,.7,.3,.6,.4])
        t=thresholds(y,p,np.ones(len(y)))["recall75"]
        self.assertGreaterEqual((p[y==1]>=t).mean(),.75)
        result=summary(y,p,np.array([False,True,True,True,False,True]))
        self.assertEqual(result["missed"],1)
        self.assertEqual(result["false_alerts"],1)
        self.assertEqual(sum(r["count"] for r in result["reliability_bins"]),len(y))


if __name__=="__main__":unittest.main()
