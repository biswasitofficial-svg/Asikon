"""Tests for nested grouped CV and strict dataset partition boundaries."""
import sys
import unittest
from pathlib import Path
import numpy as np
import pandas as pd

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"scripts"))
from studychat_grouped_cv import grouped_folds, cv, FEATURES, FAMILIES, CS
from prefix_feature_audit import studychat


def synthetic():
    rng=np.random.default_rng(3)
    features=sorted(set().union(*map(set,FEATURES.values())))
    rows=[]
    for i in range(18):
        for j in range(3):
            rows.append(dict(student=f"fake-{i}",y=int(i<9 and j==0),
                             **dict(zip(features,rng.normal(size=len(features))))))
    d=pd.DataFrame(rows)
    d["latest"]=rng.uniform(0,1,len(d))
    return d


class GroupedCVTests(unittest.TestCase):
    def test_grouped_folds_exclusive_and_cover(self):
        d=synthetic()
        counts=np.zeros(len(d),dtype=int)
        for train,test in grouped_folds(d,3,42):
            self.assertTrue(set(d.iloc[train].student).isdisjoint(d.iloc[test].student))
            self.assertEqual(d.iloc[test].y.nunique(),2)
            counts[test]+=1
        self.assertTrue(np.all(counts==1))

    def test_nested_cv_predictions_and_selected_options(self):
        d=synthetic()
        summary,folds,pred=cv(d,42)
        self.assertEqual(len(folds),3)
        for f in folds:
            for name,s in f["selections"].items():
                self.assertIn(s["features"],FAMILIES[name])
                self.assertIn(s["C"],CS)
        for key,p in pred.items():
            self.assertEqual(len(p),len(d))
            self.assertTrue(np.isfinite(p).all())
        self.assertIn("hybrid",summary)

    def test_holdout_loader_rejected(self):
        with self.assertRaisesRegex(ValueError,"development"):
            studychat("nonexistent.zip",allowed_parts=("train","holdout"))

    def test_too_few_positive_groups_rejected(self):
        d=synthetic()
        d["y"]=d.student.eq("fake-0").astype(int)
        with self.assertRaisesRegex(ValueError,"Too few"):
            list(grouped_folds(d,3,42))


if __name__=="__main__":
    unittest.main()
