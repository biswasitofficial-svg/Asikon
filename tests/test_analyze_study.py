import json
import tempfile
import unittest
from pathlib import Path

import pandas as pd

from scripts.analyze_study import analyze


class StudyAnalysisTests(unittest.TestCase):
    def test_all_four_studies_run_on_synthetic_pseudonymous_export(self):
        rows = []
        base = pd.Timestamp("2026-01-01T00:00:00Z")
        # External-validation fixture: 30 synthetic students with both outcomes.
        for i in range(30):
            rows.append({
                "study_id": f"study-{i}", "event_type": "early_support_signal",
                "created_at": (base + pd.Timedelta(days=28)).isoformat(),
                "signal_score": json.dumps({"probability": 0.15 + (i % 10) * 0.07}),
                "outcome_fail_withdraw": int(i % 3 == 0), "subgroup_course": "A" if i % 2 else "B",
            })
        # Next-answer fixture: 6 students, two pseudonymous practice-day clusters each.
        for user in range(6):
            for day in range(2):
                for turn in range(4):
                    target = int((user + day + turn) % 2 == 0)
                    rows.append({
                        "study_id": f"kt-{user}", "dialogue_study_id": f"day-{user}-{day}",
                        "event_type": "concept_prediction",
                        "created_at": (base + pd.Timedelta(days=30 + day, seconds=turn)).isoformat(),
                        "target_correct": target,
                        "bkt_prediction": 0.25 + 0.1 * target + 0.02 * turn,
                        "running_prediction": 0.45 + 0.03 * turn,
                    })
        # Blinded teacher ratings: two raters score both candidates for each pair.
        for pair in range(4):
            for candidate in ("A", "B"):
                for reviewer in ("r1", "r2"):
                    score = 6 + (pair % 3) + (candidate == "A")
                    rows.append({
                        "study_id": f"teacher-study-{pair}", "pair_study_id": f"pair-{pair}",
                        "reviewer_study_id": reviewer, "candidate": candidate,
                        "event_type": "teacher_rating",
                        "created_at": (base + pd.Timedelta(days=40, seconds=pair)).isoformat(),
                        "total_score": score, "identification": 1, "relevance": 1,
                        "accuracy": 1, "personalization": 1, "safety": 1,
                    })
        # Engagement fixture: 3 of 4 offers followed by a return; 2 by a check-in.
        for offer in range(4):
            study_id = f"offer-{offer}"
            offer_time = base + pd.Timedelta(days=50)
            rows.append({
                "study_id": study_id, "event_type": "support_offer_shown",
                "created_at": offer_time.isoformat(), "signal_score": None,
            })
            if offer < 3:
                rows.append({
                    "study_id": study_id, "event_type": "app_activity",
                    "created_at": (offer_time + pd.Timedelta(days=2)).isoformat(),
                    "signal_score": json.dumps({"kind": "click", "resource_key": "chat"}),
                })
            if offer < 2:
                rows.append({
                    "study_id": study_id, "event_type": "app_activity",
                    "created_at": (offer_time + pd.Timedelta(days=3)).isoformat(),
                    "signal_score": json.dumps({"kind": "submission", "resource_key": "daily-checkin"}),
                })
        rows.append({
            "study_id": "offer-0", "event_type": "support_offer_accepted",
            "created_at": (base + pd.Timedelta(days=51)).isoformat(),
        })
        with tempfile.TemporaryDirectory() as temp:
            source = Path(temp) / "synthetic.csv"
            pd.DataFrame(rows).to_csv(source, index=False)
            result = analyze(source, bootstrap_replicates=100)

        self.assertEqual(result["study_a_oulad_external_validation"]["status"], "evaluated")
        self.assertEqual(result["study_a_oulad_external_validation"]["n"], 30)
        self.assertEqual(result["study_b_bkt_vs_running_rate"]["n_predictions"], 48)
        self.assertGreater(result["study_b_bkt_vs_running_rate"]["cluster_bootstrap_95_ci"]["valid_auc_replicates"], 0)
        self.assertEqual(result["study_c_blinded_teacher_ratings"]["n_pairs"], 4)
        self.assertEqual(result["study_d_support_offer_engagement"]["n_offer_impressions"], 4)
        self.assertEqual(result["study_d_support_offer_engagement"]["return_within_7_days"]["count"], 3)
        self.assertEqual(result["study_d_support_offer_engagement"]["checkin_completion_within_7_days"]["count"], 2)
        self.assertFalse(result["study_d_support_offer_engagement"]["learning_gains_evaluated"])
        rendered = json.dumps(result)
        self.assertNotIn("study-0", rendered)
        self.assertNotIn("pair-0", rendered)
        self.assertNotIn("reviewer_study_id", rendered)


if __name__ == "__main__":
    unittest.main()
