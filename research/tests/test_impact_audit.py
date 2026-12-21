import unittest
import pandas as pd
from src.impact_audit import eligible
from src.risk import build_window


class ImpactTest(unittest.TestCase):
    def test_no_future_survival_requirement(self):
        frame = pd.DataFrame(dict(date_registration=[0,0,0,0,1],
                                  date_unregistration=[13,14,21,None,None]))
        self.assertEqual(list(eligible(frame,14).index), [1,2,3])
        self.assertEqual(list(eligible(frame,28).index), [3])

    def test_excludes_cutoff_and_future(self):
        key = dict(code_module='AAA',code_presentation='2014J',id_student=1)
        clicks = pd.DataFrame([dict(**key,date=i,sum_click=10,id_site=i) for i in [13,14,17]])
        tasks = pd.DataFrame([dict(**key,date_submitted=i,is_banked=0,id_assessment=i) for i in [13,14,17]])
        row = build_window(pd.DataFrame([key]),clicks,tasks,14).iloc[0]
        self.assertEqual((row.clicks,row.submitted,row.last_submission_day),(10,1,13))
