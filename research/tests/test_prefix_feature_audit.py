"""Guard timestamp-prefix feature extraction against future information."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from prefix_feature_audit import DAY_MS, prefix_features, prompt_event
from shared_experiment import partition


class PrefixTests(unittest.TestCase):
    def event(self, t, text="help with code?"):
        return prompt_event(dict(timestamp=t, chatId="synthetic", topic="a2", prompt=text,
                                 chatTotalInteractionCount=99, llm_label={"label":"synthetic"},
                                 response="synthetic assistant response"))

    def test_future_and_anchor_events_ignored(self):
        cutoff=20*DAY_MS
        prior=[self.event(cutoff-8*DAY_MS), self.event(cutoff-1)]
        base=prefix_features(prior,cutoff,3)
        extra=[self.event(cutoff,"error traceback"),self.event(cutoff+DAY_MS,"future code")]
        self.assertEqual(base,prefix_features(prior+extra,cutoff,3))
        self.assertEqual(base["prior_turns"],2)
        self.assertEqual(base["recent_7d_turns"],1)
        self.assertEqual(base["question_fraction"],1)

    def test_no_prior_history(self):
        f=prefix_features([self.event(100)],100,3)
        self.assertEqual(f["no_history"],1)
        self.assertEqual(f["days_since_last"],0)
        self.assertEqual(f["prior_turns"],0)

    def test_forbidden_fields_do_not_affect_features(self):
        r=dict(timestamp=10, chatId="s",topic="a1",prompt="debug?")
        baseline=prompt_event(r)
        r.update(response="target answer",chatTotalInteractionCount=900,
                 messages=["future details"],llm_label={"label":"future"},score=0.0)
        self.assertEqual(baseline,prompt_event(r))

    def test_partition_deterministic_and_exclusive(self):
        synthetic=[f"fake-{i}" for i in range(175)]
        a=partition(synthetic,"ASIKON-v1:")
        b=partition(list(reversed(synthetic)),"ASIKON-v1:")
        self.assertEqual(a,b)
        self.assertEqual(len(a),175)
        self.assertEqual(sum(p=="holdout" for p in a.values()),35)

if __name__=="__main__":
    unittest.main()
