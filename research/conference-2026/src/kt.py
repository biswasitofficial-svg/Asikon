"""Grouped next-response prediction on the official CoMTA annotations."""
import argparse
import ast
import hashlib
import json
from collections import defaultdict

import numpy as np
import pandas as pd
from scipy.optimize import minimize
from sklearn.model_selection import GroupKFold

from src.common import ROOT, SEED, metrics

FIXED_BKT = (0.3, 0.1, 0.2, 0.1)
OFFICIAL_HASH = "fdfebc0108bec3f6eab0839a5ccc8b58f24ba4c0e55e2511e67c7116845de9e1"
REVISION = "c61f335f89005161b6ef439872cc1735bee26745"


def load(path):
    dialogues = []
    dropped = 0
    for row in pd.read_csv(path).itertuples():
        annotation = ast.literal_eval(row.annotation)
        turns = ast.literal_eval(row.dialogue)
        expected = ast.literal_eval(row.meta_data).get("expected_result")
        events = []
        for index, turn in enumerate(turns):
            label = annotation.get(f"turn {turn['turn']}", {})
            concepts = tuple(sorted(set(label.get("kcs", []))))
            correct = label.get("correct")
            if index == len(turns) - 1 and concepts and expected is not None:
                correct = expected == "Answer Accepted"
            if type(correct) is not bool or not concepts:
                dropped += 1
                continue
            events.append((turn["turn"], concepts, int(correct)))
        if events:
            dialogues.append((row.index, events))
    return dialogues, dropped


def trace(events, parameters):
    prior, learn, guess, slip = parameters
    state = defaultdict(lambda: prior)
    for _, concepts, target in events:
        p = np.asarray([state[concept] for concept in concepts])
        probability = p * (1 - slip) + (1 - p) * guess
        yield float(probability.mean()), p
        posterior = p * (1 - slip) / probability if target else p * slip / (1 - probability)
        for concept, value in zip(concepts, posterior):
            state[concept] = value + (1 - value) * learn


def fit_bkt(dialogues):
    def loss(parameters):
        terms = []
        for _, events in dialogues:
            for (_, _, target), (probability, _) in zip(events, trace(events, parameters)):
                terms.append(-np.log(probability if target else 1 - probability))
        return np.mean(terms)

    fit = minimize(loss, [0.3, 0.1, 0.2, 0.1], method="L-BFGS-B",
                   bounds=[(0.01, 0.98), (0.001, 0.8), (0.01, 0.49), (0.01, 0.49)])
    if not fit.success:
        raise RuntimeError(fit.message)
    return fit.x


def evaluate(path, fit, neural):
    fingerprint = hashlib.sha256(path.read_bytes()).hexdigest()
    if (fit or neural) and (fingerprint == OFFICIAL_HASH or path.name == "comta_atc.csv"):
        raise ValueError("The official CoMTA release permits evaluation only. Use a separately authorized dataset to fit models.")
    dialogues, dropped = load(path)
    group = [item[0] for item in dialogues]
    predictions, split, scores = [], [], []
    for fold, (train_idx, test_idx) in enumerate(GroupKFold(5).split(dialogues, groups=group), 1):
        training = [dialogues[i] for i in train_idx]
        test = [dialogues[i] for i in test_idx]
        assert {x[0] for x in training}.isdisjoint(x[0] for x in test)
        split.extend({"fold": fold, "dialogue": dia, "partition": part}
                     for part, rows in (("train", training), ("test", test)) for dia, _ in rows)
        parameters = fit_bkt(training) if fit else FIXED_BKT
        if fit:
            (ROOT / f"models/bkt_fold_{fold}.json").write_text(json.dumps(parameters.tolist()))
        rows = []
        for dia, events in test:
            for (turn, concepts, target), (probability, state) in zip(events, trace(events, parameters)):
                rows.append({"fold": fold, "dialogue": dia, "turn": turn, "target": target,
                             "concepts": json.dumps(concepts), "probability": probability,
                             "prior_mastery": json.dumps(state.tolist())})
        frame = pd.DataFrame(rows)
        probabilities = {"BKT fitted" if fit else "BKT fixed": frame.probability.to_numpy()}
        if neural:
            from src.neural import fit_neural
            for model_name in ("DKT", "AKT-style"):
                probabilities[model_name] = fit_neural(training, test, fold, model_name)
        for name, probability in probabilities.items():
            scores.append({"model": name, "fold": fold, **metrics(frame.target, probability)})
            predictions.append(frame.assign(model=name, probability=probability,
                                            prior_mastery=frame.prior_mastery if name.startswith("BKT") else None))
    out = pd.concat(predictions)
    for model, frame in out.groupby("model"):
        scores.append({"model": model, "fold": "pooled", **metrics(frame.target, frame.probability)})
    out.to_csv(ROOT / "evaluation/kt_predictions.csv", index=False)
    pd.DataFrame(scores).to_csv(ROOT / "evaluation/kt_metrics.csv", index=False)
    pd.DataFrame(split).to_csv(ROOT / "evaluation/kt_split.csv", index=False)
    (ROOT / "evaluation/kt_run.json").write_text(json.dumps({
        "seed": SEED, "revision": REVISION, "sha256": fingerprint, "fitted": fit, "neural_fitted": neural,
        "fixed_bkt_parameters": list(FIXED_BKT) if not fit else None,
        "dialogues_loaded": len(pd.read_csv(path)), "usable_dialogues": len(dialogues),
        "usable_turns": sum(len(events) for _, events in dialogues), "excluded_turns": dropped,
        "concepts": len({kc for _, events in dialogues for _, kcs, _ in events for kc in kcs}),
        "source": "https://github.com/umass-ml4ed/dialogue-kt",
    }, indent=2))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--csv", type=type(ROOT), default=ROOT / "data/comta_atc.csv")
    parser.add_argument("--fit-authorized-data", action="store_true",
                        help="Fit BKT only on separately sourced data whose license permits training.")
    parser.add_argument("--neural", action="store_true",
                        help="Fit neural baselines on separately authorized data.")
    args = parser.parse_args()
    evaluate(args.csv.resolve(), args.fit_authorized_data, args.neural)

