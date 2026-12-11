"""Analyse the four pre-registered Asikon studies from a pseudonymised CSV export.

No participant-level identifiers are emitted. Use synthetic fixtures in development.
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np
import pandas as pd
from scipy.optimize import minimize
from scipy.special import expit, logit
from sklearn.metrics import brier_score_loss, cohen_kappa_score, log_loss, roc_auc_score


def _json_value(value):
    if isinstance(value, dict):
        return value
    if value is None or (isinstance(value, float) and np.isnan(value)):
        return {}
    try:
        return json.loads(value)
    except (TypeError, ValueError):
        return {}


def _number(value):
    try:
        result = float(value)
        return result if np.isfinite(result) else None
    except (TypeError, ValueError):
        return None


def _auc(y, probability):
    return float(roc_auc_score(y, probability)) if len(set(y)) == 2 else None


def _calibration(y, probability):
    if len(set(y)) != 2:
        return {"intercept": None, "slope": None}
    x = logit(np.clip(np.asarray(probability, dtype=float), 1e-6, 1 - 1e-6))
    target = np.asarray(y, dtype=float)

    def objective(params):
        linear = params[0] + params[1] * x
        return float(np.sum(np.logaddexp(0, linear) - target * linear))

    fit = minimize(objective, np.array([0.0, 1.0]), method="BFGS")
    return {
        "intercept": float(fit.x[0]) if fit.success else None,
        "slope": float(fit.x[1]) if fit.success else None,
    }


def _wilson(successes, total):
    if total == 0:
        return [None, None]
    z = 1.959963984540054
    p = successes / total
    den = 1 + z * z / total
    centre = (p + z * z / (2 * total)) / den
    half = z * np.sqrt((p * (1 - p) + z * z / (4 * total)) / total) / den
    return [float(max(0, centre - half)), float(min(1, centre + half))]


def _bootstrap_cluster_differences(frame, replicates=2000, seed=20261212):
    if frame.empty:
        return {"auc_difference_bkt_minus_running": [None, None],
                "brier_difference_bkt_minus_running": [None, None],
                "valid_auc_replicates": 0, "valid_brier_replicates": 0}
    rng = np.random.default_rng(seed)
    users = frame["study_id"].dropna().unique().tolist()
    auc_diffs, brier_diffs = [], []
    user_groups = {user: group for user, group in frame.groupby("study_id", sort=False)}
    for _ in range(replicates):
        sampled = []
        for user in rng.choice(users, size=len(users), replace=True):
            group = user_groups[user]
            cluster_column = "dialogue_study_id" if "dialogue_study_id" in group and group["dialogue_study_id"].notna().any() else None
            if cluster_column:
                clusters = group[cluster_column].dropna().unique().tolist()
                if clusters:
                    chosen = rng.choice(clusters, size=len(clusters), replace=True)
                    sampled.extend(group[group[cluster_column] == cluster] for cluster in chosen)
                else:
                    sampled.append(group)
            else:
                sampled.append(group)
        sample = pd.concat(sampled, ignore_index=True)
        y = sample["target_correct"].astype(int).tolist()
        bkt = sample["bkt_prediction"].astype(float).tolist()
        running = sample["running_prediction"].astype(float).tolist()
        auc_bkt, auc_running = _auc(y, bkt), _auc(y, running)
        if auc_bkt is not None and auc_running is not None:
            auc_diffs.append(auc_bkt - auc_running)
        brier_bkt = brier_score_loss(y, bkt)
        brier_running = brier_score_loss(y, running)
        brier_diffs.append(float(brier_bkt - brier_running))
    def interval(values):
        return [float(np.quantile(values, .025)), float(np.quantile(values, .975))] if values else [None, None]
    return {
        "auc_difference_bkt_minus_running": interval(auc_diffs),
        "brier_difference_bkt_minus_running": interval(brier_diffs),
        "valid_auc_replicates": len(auc_diffs),
        "valid_brier_replicates": len(brier_diffs),
        "method": "two-stage bootstrap: pseudonymous study IDs, then practice-day/dialogue clusters",
    }


def _study_a(frame):
    rows = frame[frame["event_type"] == "early_support_signal"].copy()
    if rows.empty or "outcome_fail_withdraw" not in rows:
        return {"status": "not_evaluated", "reason": "No joined end-of-semester outcome labels are present in the export."}
    rows["probability"] = rows["signal_score"].map(lambda x: _number(_json_value(x).get("probability")))
    rows["outcome"] = pd.to_numeric(rows["outcome_fail_withdraw"], errors="coerce")
    rows = rows.dropna(subset=["probability", "outcome", "study_id"])
    rows = rows.sort_values("created_at").drop_duplicates("study_id", keep="first")
    if rows.empty:
        return {"status": "not_evaluated", "reason": "No complete pseudonymous outcome/prediction pairs."}
    y = rows["outcome"].astype(int).tolist()
    p = rows["probability"].clip(0, 1).tolist()
    result = {
        "status": "evaluated",
        "n": len(rows),
        "events": int(sum(y)),
        "non_events": int(len(y) - sum(y)),
        "roc_auc": _auc(y, p),
        "brier": float(brier_score_loss(y, p)),
        "recall_at_0_5": float(sum(1 for target, pred in zip(y, p) if target == 1 and pred >= .5) / max(1, sum(y))),
        "calibration": _calibration(y, p),
    }
    subgroup_results = {}
    for column in [c for c in rows.columns if c.startswith("subgroup_")]:
        groups = []
        for value, group in rows.groupby(column, dropna=True):
            gy = group["outcome"].astype(int).tolist()
            if sum(gy) < 20 or len(gy) - sum(gy) < 20:
                continue
            gp = group["probability"].astype(float).tolist()
            groups.append({"group": str(value), "n": len(group), "events": int(sum(gy)),
                           "roc_auc": _auc(gy, gp), "brier": float(brier_score_loss(gy, gp))})
        if groups:
            subgroup_results[column] = groups
    result["consented_subgroups"] = subgroup_results
    return result


def _study_b(frame, replicates=2000):
    rows = frame[frame["event_type"] == "concept_prediction"].copy()
    needed = ["study_id", "target_correct", "bkt_prediction", "running_prediction"]
    rows = rows.dropna(subset=[c for c in needed if c in rows])
    if rows.empty:
        return {"status": "not_evaluated", "reason": "No consented next-answer predictions."}
    y = rows["target_correct"].astype(int).tolist()
    bkt = rows["bkt_prediction"].astype(float).tolist()
    running = rows["running_prediction"].astype(float).tolist()
    return {
        "status": "evaluated",
        "n_predictions": len(rows),
        "n_students": int(rows["study_id"].nunique()),
        "bkt": {"roc_auc": _auc(y, bkt), "brier": float(brier_score_loss(y, bkt)), "log_loss": float(log_loss(y, bkt, labels=[0, 1]))},
        "running_rate": {"roc_auc": _auc(y, running), "brier": float(brier_score_loss(y, running)), "log_loss": float(log_loss(y, running, labels=[0, 1]))},
        "cluster_bootstrap_95_ci": _bootstrap_cluster_differences(rows, replicates=replicates),
    }


def _study_c(frame, replicates=2000, seed=20261212):
    rows = frame[frame["event_type"] == "teacher_rating"].copy()
    rows["total_score"] = pd.to_numeric(rows.get("total_score"), errors="coerce")
    rows = rows.dropna(subset=["pair_study_id", "candidate", "total_score", "reviewer_study_id"])
    if rows.empty:
        return {"status": "not_evaluated", "reason": "No consented blinded teacher ratings."}
    means = {}
    for candidate in ["A", "B"]:
        subset = rows[rows["candidate"] == candidate]
        means[candidate] = {
            "n_ratings": len(subset),
            "mean_total_score": float(subset["total_score"].mean()) if len(subset) else None,
            "criteria_means": {
                key: float(pd.to_numeric(subset[key], errors="coerce").mean())
                for key in ["identification", "relevance", "accuracy", "personalization", "safety"]
                if key in subset and subset[key].notna().any()
            },
        }
    pivot = rows.pivot_table(index="pair_study_id", columns="candidate", values="total_score", aggfunc="mean").dropna(subset=["A", "B"])
    differences = (pivot["A"] - pivot["B"]).to_numpy(dtype=float)
    rng = np.random.default_rng(seed)
    boot = [float(np.mean(rng.choice(differences, size=len(differences), replace=True))) for _ in range(replicates)] if len(differences) else []
    agreement = {}
    for candidate in ["A", "B"]:
        subset = rows[rows["candidate"] == candidate]
        left, right = [], []
        for _, group in subset.groupby("pair_study_id"):
            values = group["total_score"].tolist()
            for i in range(len(values)):
                for j in range(i + 1, len(values)):
                    left.append(values[i]); right.append(values[j])
        kappa = None
        if len(left) >= 2:
            try:
                kappa = float(cohen_kappa_score(left, right, weights="quadratic", labels=list(range(11))))
            except (ValueError, ZeroDivisionError):
                kappa = None
            if kappa is not None and not np.isfinite(kappa):
                kappa = None
        agreement[candidate] = {"quadratic_weighted_kappa": kappa, "paired_rater_comparisons": len(left)}
    return {
        "status": "evaluated",
        "n_pairs": int(pivot.shape[0]),
        "n_candidate_ratings": len(rows),
        "candidate_scores": means,
        "paired_total_score_difference_A_minus_B": float(np.mean(differences)) if len(differences) else None,
        "paired_difference_bootstrap_95_ci": [float(np.quantile(boot, .025)), float(np.quantile(boot, .975))] if boot else [None, None],
        "inter_rater_agreement": agreement,
    }


def _study_d(frame):
    offers = frame[frame["event_type"] == "support_offer_shown"].copy()
    activity = frame[frame["event_type"] == "app_activity"].copy()
    if offers.empty:
        return {"status": "not_evaluated", "reason": "No consented support-offer impressions."}
    offers["created_at"] = pd.to_datetime(offers["created_at"], utc=True, errors="coerce")
    activity["created_at"] = pd.to_datetime(activity["created_at"], utc=True, errors="coerce")
    activity["activity"] = activity["signal_score"].map(_json_value)
    returned, checkins = [], []
    for _, offer in offers.dropna(subset=["created_at", "study_id"]).iterrows():
        window = activity[
            (activity["study_id"] == offer["study_id"]) &
            (activity["created_at"] > offer["created_at"]) &
            (activity["created_at"] <= offer["created_at"] + pd.Timedelta(days=7))
        ]
        returned.append(not window.empty)
        checkins.append(any(
            item.get("kind") == "submission" and "check" in str(item.get("resource_key", "")).lower()
            for item in window["activity"].tolist()
        ))
    acceptances = frame[frame["event_type"] == "support_offer_accepted"]
    n, n_return, n_checkin = len(offers), sum(returned), sum(checkins)
    return {
        "status": "evaluated",
        "n_offer_impressions": n,
        "n_students": int(offers["study_id"].nunique()),
        "return_within_7_days": {"count": int(n_return), "rate": float(n_return / n), "wilson_95_ci": _wilson(n_return, n)},
        "checkin_completion_within_7_days": {"count": int(n_checkin), "rate": float(n_checkin / n), "wilson_95_ci": _wilson(n_checkin, n)},
        "accepted_offers": int(acceptances["study_id"].nunique()),
        "learning_gains_evaluated": False,
    }


def analyze(path, bootstrap_replicates=2000):
    frame = pd.read_csv(path)
    required = {"study_id", "event_type", "created_at"}
    missing = required - set(frame.columns)
    if missing:
        raise ValueError("Export is missing required columns: " + ", ".join(sorted(missing)))
    return {
        "protocol_version": "1.0",
        "synthetic_or_real_data": "caller must label the export; script does not infer consent",
        "study_a_oulad_external_validation": _study_a(frame),
        "study_b_bkt_vs_running_rate": _study_b(frame, replicates=bootstrap_replicates),
        "study_c_blinded_teacher_ratings": _study_c(frame, replicates=bootstrap_replicates),
        "study_d_support_offer_engagement": _study_d(frame),
        "privacy_note": "Aggregate metrics only; no pseudonymous or raw identifiers are emitted.",
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", required=True, type=Path, help="CSV exported from asikon_research_export")
    parser.add_argument("--output", type=Path, help="Optional JSON report path")
    parser.add_argument("--bootstrap-replicates", type=int, default=2000)
    args = parser.parse_args()
    result = analyze(args.input, bootstrap_replicates=max(100, args.bootstrap_replicates))
    rendered = json.dumps(result, indent=2, sort_keys=True, allow_nan=False) + "\n"
    if args.output:
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(rendered)
    print(rendered, end="")


if __name__ == "__main__":
    main()
