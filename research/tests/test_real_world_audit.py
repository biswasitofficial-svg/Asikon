import unittest
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"scripts"))
from real_world_audit import policy,stress

class AuditTests(unittest.TestCase):
    def test_confusion_arithmetic(self):
        p=policy(175,6,0,3)
        self.assertAlmostEqual(p["accuracy"],166/175)
        self.assertAlmostEqual(p["no_alert_accuracy"],169/175)
        self.assertEqual(p["recall"],0)
        self.assertEqual(p["fn"],6)
        with self.assertRaises(ValueError): policy(20,5,7,0)

    def test_synthetic_stress_and_abstention(self):
        r=stress()
        self.assertEqual(r["exact"]["expected_verdict"],24)
        self.assertEqual(r["paraphrase"]["abstained"],24)
        for key in ("ambiguous","override_attempt"):
            self.assertEqual(r[key]["abstained"],12)
            self.assertEqual(r[key]["incorrect_scored_verdict"],0)

if __name__=="__main__": unittest.main()
