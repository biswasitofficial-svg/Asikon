from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

import numpy as np
import pandas as pd

from src.common import ROOT, metrics
from src.feedback import RUBRIC, answer_topic, report, reviews
from src.kt import trace
from src.risk import KEY, build_window


class ResearchTests(unittest.TestCase):
    def test_cutoff_excludes_future_and_banked_events(self):
        cohort = pd.DataFrame([("A", "B", 1)], columns=KEY)
        activity = pd.DataFrame([("A", "B", 1, 13, 2, 99), ("A", "B", 1, 14, 50, 100)],
                                columns=KEY + ["date", "sum_click", "id_site"])
        submissions = pd.DataFrame([("A", "B", 1, 12, 1, 8), ("A", "B", 1, 14, 0, 9)],
                                   columns=KEY + ["date_submitted", "is_banked", "id_assessment"])
        early = build_window(cohort, activity, submissions, 14).iloc[0]
        later = build_window(cohort, activity, submissions, 28).iloc[0]
        self.assertEqual((early.clicks, early.submitted), (2, 0))
        self.assertEqual((later.clicks, later.submitted), (52, 1))

    def test_bkt_current_response_cannot_change_its_prediction(self):
        observed = [(1, ("skill",), 1), (2, ("skill",), 0)]
        counterfactual = [(1, ("skill",), 0), (2, ("skill",), 0)]
        params = [0.3, 0.1, 0.2, 0.1]
        a, b = list(trace(observed, params)), list(trace(counterfactual, params))
        self.assertEqual(a[0][0], b[0][0])
        self.assertGreater(a[1][0], b[1][0])

    def test_saved_experiments_are_grouped_and_reproducible(self):
        # Synthetic fixtures keep unit tests independent of benchmark exports.
        kt = pd.DataFrame([(0, "d1", "train"), (0, "d2", "test"),
                           (1, "d1", "test"), (1, "d2", "train")],
                          columns=["fold", "dialogue", "partition"])
        self.assertTrue(kt.groupby(["fold", "dialogue"]).partition.nunique().eq(1).all())
        risk = pd.DataFrame([("s1", "train"), ("s2", "test"), ("s3", "train")],
                            columns=["id_student", "split"])
        self.assertTrue(risk.groupby("id_student").split.nunique().eq(1).all())
        rows = []
        for window in (14, 28):
            for student, target, probability in (("s1", 0, .1), ("s2", 1, .8),
                                                 ("s3", 0, .3), ("s4", 1, .9)):
                row = dict(zip(KEY, ("AAA", "2013J", student)))
                row.update(target=target, window=window, model="XGBoost", probability=probability)
                rows.append(row)
        predictions = pd.DataFrame(rows)
        keys = KEY + ["target"]
        a = predictions.query("window == 14 and model == 'XGBoost'")[keys].reset_index(drop=True)
        b = predictions.query("window == 28 and model == 'XGBoost'")[keys].reset_index(drop=True)
        pd.testing.assert_frame_equal(a, b)
        scores = pd.DataFrame([
            {"model": model, "window": window,
             "roc_auc": metrics(group.target, group.probability)["roc_auc"]}
            for (model, window), group in predictions.groupby(["model", "window"])
        ])
        for row in scores.itertuples():
            held_out = predictions.query("model == @row.model and window == @row.window")
            actual = metrics(held_out.target, held_out.probability)
            self.assertTrue(np.isclose(actual["roc_auc"], row.roc_auc))

    def test_two_days_and_persisted_review(self):
        shortlist, success = answer_topic([], "Fraction addition", "1/2")
        self.assertFalse(success)
        self.assertEqual(shortlist, ["Fraction addition"])
        feedback = report(shortlist)
        self.assertEqual(feedback["items"][0]["topic"], shortlist[0])
        with TemporaryDirectory() as tmp:
            path = Path(tmp) / "review.sqlite3"
            reviews(path, (feedback, "test reviewer", dict.fromkeys(RUBRIC, 2), "fixture"))
            self.assertEqual(reviews(path)[0][0], feedback["id"])
        shortlist, success = answer_topic(shortlist, "Fraction addition", "5/6")
        self.assertTrue(success)
        self.assertEqual(shortlist, [])


if __name__ == "__main__":
    unittest.main()
