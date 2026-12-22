"""StudyChat timestamp-prefix feature audit and development ablation.

No holdout outcome evaluation or row output. OULAD audit reads identity/schedule
metadata only; no second model is trained here. No CoMTA access.
"""
import argparse
import hashlib
import json
import platform
import re
from collections import defaultdict, Counter
from pathlib import Path
from zipfile import ZipFile

import numpy as np
import pandas as pd
import sklearn
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.metrics import average_precision_score, roc_auc_score, brier_score_loss, precision_recall_curve

from shared_experiment import partition, PARTS, SEED

DAY_MS = 86_400_000
TOPICS = tuple(f"a{i}" for i in range(1, 8))
SCORE_FEATURES = ["previous", "latest", "mean", "change", "position"]
PREFIX_FEATURES = ["position", "prior_turns", "prior_chats", "prior_topics",
                   "prior_active_days", "recent_7d_turns", "days_since_last",
                   "mean_prompt_words", "question_fraction", "debug_fraction",
                   "code_fraction", "no_history"]
GROUPS = {"position": ["position"], "prefix_only": PREFIX_FEATURES,
          "score_only_retrospective": SCORE_FEATURES,
          "score_plus_prefix_retrospective": list(dict.fromkeys(SCORE_FEATURES + PREFIX_FEATURES))}
DEBUG = re.compile(r"\b(error|exception|bug|traceback|debug|failed|failure)\b", re.I)
CODE = re.compile(r"```|\b(def|class|import|function|python|java|code)\b", re.I)


def sha(path):
    with open(path, "rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def prompt_event(r):
    """Keep only turn-local features, never assistant text/LLM labels/full-chat size."""
    p = r["prompt"]
    if not isinstance(p, str):
        raise ValueError("Non-text prompt")
    return (int(r["timestamp"]), r["chatId"], r["topic"],
            len(p.split()), int("?" in p), int(bool(DEBUG.search(p))),
            int(bool(CODE.search(p))))


def prefix_features(events, cutoff, position):
    # Same timestamp as anchor is excluded, as are ALL future events.
    prior = [e for e in events if e[0] < cutoff]
    n = len(prior)
    return dict(position=position / 7, prior_turns=n,
                prior_chats=len({e[1] for e in prior}),
                prior_topics=len({e[2] for e in prior}),
                prior_active_days=len({e[0] // DAY_MS for e in prior}),
                recent_7d_turns=sum(e[0] >= cutoff - 7 * DAY_MS for e in prior),
                days_since_last=(cutoff - max(e[0] for e in prior)) / DAY_MS if n else 0.,
                mean_prompt_words=sum(e[3] for e in prior) / n if n else 0.,
                question_fraction=sum(e[4] for e in prior) / n if n else 0.,
                debug_fraction=sum(e[5] for e in prior) / n if n else 0.,
                code_fraction=sum(e[6] for e in prior) / n if n else 0.,
                no_history=int(n == 0))


def studychat(archive, allowed_parts=tuple(PARTS[:3])):
    allowed_parts = tuple(allowed_parts)
    if not allowed_parts or not set(allowed_parts).issubset(PARTS[:3]):
        raise ValueError("Only development partitions may be loaded")
    with ZipFile(archive) as z:
        # First pass reads identifiers only for coverage and deterministic split.
        chat_keys = set()
        for line in z.open("data.jsonl"):
            r = json.loads(line)
            chat_keys.add((r["semester"], r["userId"]))
        id_frames = [pd.read_csv(z.open(f"scores/{s}_grades_released_normalized.csv"),
                                 usecols=["userId"]).assign(semester=s) for s in ("f24", "s25")]
        identities = pd.concat(id_frames, ignore_index=True)
        assert not identities.duplicated(["semester", "userId"]).any()
        matched = identities[[k in chat_keys for k in zip(identities.semester, identities.userId)]]
        assert len(matched) == matched.userId.nunique() == 175
        split = partition(matched.userId, "ASIKON-v1:")
        counts = dict(Counter(split.values()))
        assert counts == dict(train=88, validation=26, calibration=26, holdout=35)
        eligible = {(r.semester, r.userId) for r in matched.itertuples()
                    if split[r.userId] in allowed_parts}
        events = defaultdict(list)
        seen = set()
        turns = 0
        for line in z.open("data.jsonl"):
            r = json.loads(line)
            k = r["semester"], r["userId"]
            if k not in eligible:
                continue
            turn_key = k + (r["chatId"], int(r["interactionCount"]))
            if turn_key in seen:
                raise ValueError("Duplicate development dialogue turn")
            seen.add(turn_key)
            if r["topic"] not in TOPICS or int(r["timestamp"]) <= 0:
                raise ValueError("Invalid topic or timestamp")
            events[k].append(prompt_event(r))
            turns += 1
        # Score records are filtered to development users immediately, never scored on holdout.
        # CSV parser necessarily deserializes chunks, but no holdout score is retained or analyzed.
        rows, missing_anchors, missing_scores = [], Counter(), Counter()
        for s in ("f24", "s25"):
            scores = pd.read_csv(z.open(f"scores/{s}_grades_released_normalized.csv"),
                                 usecols=["userId", *TOPICS])
            scores = scores[scores.userId.map(split).isin(allowed_parts)]
            for r in scores.itertuples():
                k = s, r.userId
                assert k in eligible
                history = events[k]
                anchors = {}
                for e in history:
                    anchors[e[2]] = min(anchors.get(e[2], e[0]), e[0])
                part = split[r.userId]
                for i in range(3, 8):
                    topic = f"a{i}"
                    if topic not in anchors:
                        missing_anchors[part] += 1
                        continue
                    vals = [getattr(r, f"a{j}") for j in (i-2, i-1, i)]
                    if not np.isfinite(vals).all():
                        missing_scores[part] += 1
                        continue
                    a, b, c = np.clip(vals, 0, 1)
                    f = prefix_features(history, anchors[topic], i)
                    rows.append(dict(student=r.userId, part=part, y=int(c < .8),
                                     previous=a, latest=b, mean=(a+b)/2, change=b-a, **f))
    d = pd.DataFrame(rows)
    assert set(d.part).issubset(allowed_parts)
    assert d.groupby("student").part.nunique().max() == 1
    assert set(d.student).isdisjoint({u for u, p in split.items() if p == "holdout"})
    audit = {"matched_students": len(matched), "partition_students": counts,
             "loaded_partitions": list(allowed_parts),
             "development_turns": turns, "development_duplicate_turns": 0,
             "missing_topic_anchor_rows": dict(missing_anchors),
             "missing_score_rows": dict(missing_scores), "holdout_scored": False}
    return d, audit


def metrics(y, p, t):
    y = np.asarray(y)
    f = p >= t
    tp = int((f & (y == 1)).sum())
    fp = int((f & (y == 0)).sum())
    npos = int(y.sum())
    return dict(roc_auc=float(roc_auc_score(y, p)), average_precision=float(average_precision_score(y, p)),
                brier=float(brier_score_loss(y, p)), threshold=float(t), true_alerts=tp,
                false_alerts=fp, missed=npos-tp, precision=tp/max(1,tp+fp),
                recall=tp/npos, flagged=int(f.sum()), rows=len(y), positives=npos)


def choose_threshold(y, p):
    pr, rec, ts = precision_recall_curve(y, p)
    eligible = np.where(rec[:-1] >= .75)[0]
    return float(ts[max(eligible, key=lambda i: (pr[i], ts[i]))])


def evaluate(d):
    tr, va, ca = [d[d.part.eq(p)] for p in PARTS[:3]]
    for q in (tr, va, ca):
        if q.y.nunique() != 2:
            raise ValueError("Need both classes in each development partition")
    results = {}
    for name, features in GROUPS.items():
        # Fixed model and hyperparameters across ablations. No model selection
        # on calibration or holdout. A threshold is learned from calibration only.
        model = make_pipeline(StandardScaler(), LogisticRegression(C=1, max_iter=1000, random_state=SEED))
        model.fit(tr[features], tr.y)
        pva = model.predict_proba(va[features])[:,1]
        pca = model.predict_proba(ca[features])[:,1]
        # Validation ranking metrics only; calibration threshold performance is descriptive.
        # Do NOT transport calibration-derived threshold backward to validation.
        t = choose_threshold(ca.y, pca)
        results[name] = {"features": features, "validation": {
            "roc_auc": float(roc_auc_score(va.y, pva)),
            "average_precision": float(average_precision_score(va.y, pva)),
            "brier": float(brier_score_loss(va.y, pva))},
            "calibration_in_sample_threshold": metrics(ca.y, pca, t)}
    results["prevalence_baseline"] = {"validation": {
        "roc_auc": .5, "average_precision": float(va.y.mean()),
        "brier": float(brier_score_loss(va.y, np.full(len(va), tr.y.mean())))}}
    return results


def oulad_identity_audit(archive):
    with ZipFile(archive) as z:
        info = pd.read_csv(z.open("studentInfo.csv"), usecols=["code_module","code_presentation","id_student"])
        reg = pd.read_csv(z.open("studentRegistration.csv"), usecols=["code_module","code_presentation","id_student","date_registration","date_unregistration"], na_values=["?"])
    keys = ["code_module","code_presentation","id_student"]
    assert not info.duplicated(keys).any() and not reg.duplicated(keys).any()
    cohort = info.merge(reg, on=keys, validate="one_to_one")
    assert len(cohort) == len(info) == len(reg)
    split = partition(info.id_student, "ASIKON-OULAD-v1:")
    info["part"] = info.id_student.map(split)
    assert info.groupby("id_student").part.nunique().max() == 1
    temporal = set(info.loc[info.code_presentation.eq("2014J"),"id_student"])
    overlap = {p: len(temporal & {u for u, q in split.items() if q == p}) for p in PARTS}
    windows = {}
    for cutoff in (14, 28):
        w = cohort[cohort.date_registration.le(0) & (cohort.date_unregistration.isna() | cohort.date_unregistration.ge(cutoff))]
        windows[str(cutoff)] = {"enrollments": len(w), "students": w.id_student.nunique()}
    return {"global_students": info.id_student.nunique(), "enrollments": len(info),
            "partition_students": dict(Counter(split.values())), "overlap_between_partitions": 0,
            "historical_2014J_identity_overlap_by_partition": overlap,
            "day_specific_eligible_counts": windows,
            "note": "Historical 2014J and shared holdouts are already reported. Neither is untouched; distinct endpoints and protocols must not be conflated."}


def run(study, oulad, output):
    expected = {"StudyChat": "0f74f60c475df8c72cf653a5182c94909d8be53c15dd7f34f01391fb206f3d73",
                "OULAD": "f2ed1902616c1fe8d2824d872c0b7d2d72be435bf0124d077044fe4be2c6d3e4"}
    hashes = {"StudyChat": sha(study), "OULAD": sha(oulad)}
    if hashes != expected:
        raise ValueError("Source archives do not match existing locked manifest")
    d, audit = studychat(study)
    audit["development_rows"] = {p: {"students": int(g.student.nunique()), "rows": len(g),
                                     "positives": int(g.y.sum()), "no_prior_history": int(g.no_history.sum())}
                                 for p,g in d.groupby("part")}
    report = {"stage": "development only; retrospective topic-anchor ablation",
              "source_sha256": hashes, "seed": SEED, "python": platform.python_version(),
              "sklearn": sklearn.__version__, "pandas": pd.__version__, "numpy": np.__version__,
              "studychat": audit, "oulad": oulad_identity_audit(oulad),
              "models": evaluate(d), "limitations": [
                  "Topic first observed prompt is not a verified pre-submission or due-date cutoff.",
                  "Grade release timestamps unavailable; score features are retrospective only.",
                  "Prompt indicators are behavioral proxies, not correctness or mastery.",
                  "StudyChat target is assignment score below 80%, not final failure/dropout.",
                  "Holdouts already evaluated historically; no new holdout predictions or tuning.",
                  "CoMTA evaluation-only; no raw records, IDs, model training or new output from CoMTA."]}
    Path(output).write_text(json.dumps(report, indent=2)+"\n")


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("studychat")
    p.add_argument("oulad")
    p.add_argument("output")
    a = p.parse_args()
    run(a.studychat, a.oulad, a.output)
