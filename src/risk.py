"""Train day-14 and day-28 models on a common OULAD enrollment cohort."""
import argparse
import hashlib
import json
from zipfile import ZipFile

import joblib
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.ensemble import RandomForestClassifier
from sklearn.model_selection import GroupShuffleSplit
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

from src.common import ROOT, SEED, metrics

KEY = ["code_module", "code_presentation", "id_student"]
TARGET = {"Fail": 1, "Withdrawn": 1, "Pass": 0, "Distinction": 0}
RISK_FEATURES = ["clicks", "active_days", "sites", "submitted", "last_submission_day"]


def build_window(cohort, activity, submissions, cutoff):
    clicks = activity.loc[activity.date.ge(0) & activity.date.lt(cutoff)]
    click_summary = clicks.groupby(KEY).agg(
        clicks=("sum_click", "sum"), active_days=("date", "nunique"),
        sites=("id_site", "nunique"),
    )
    available = submissions.loc[submissions.date_submitted.ge(0) &
                                submissions.date_submitted.lt(cutoff) &
                                submissions.is_banked.eq(0)]
    summary = available.groupby(KEY).agg(
        submitted=("id_assessment", "nunique"),
        last_submission_day=("date_submitted", "max"),
    )
    return cohort.join(click_summary, on=KEY).join(summary, on=KEY).fillna({
        "clicks": 0, "active_days": 0, "sites": 0, "submitted": 0,
        "last_submission_day": -1,
    })


def train(archive):
    with ZipFile(archive) as source:
        def load(name, usecols=None):
            path = next(p for p in source.namelist() if p.rsplit("/", 1)[-1] == name + ".csv")
            with source.open(path) as file:
                return pd.read_csv(file, usecols=usecols, na_values=["?"])

        students = load("studentInfo", KEY + ["final_result"])
        registration = load("studentRegistration")
        activity = load("studentVle", KEY + ["date", "sum_click", "id_site"])
        assignments = load("assessments", KEY[:2] + ["id_assessment"])
        submissions = load("studentAssessment", ["id_student", "id_assessment",
                                                  "date_submitted", "is_banked"])
    cohort = students.merge(registration, on=KEY, validate="one_to_one")
    for column in ("date_registration", "date_unregistration"):
        cohort[column] = pd.to_numeric(cohort[column], errors="raise")
    cohort = cohort.loc[cohort.date_registration.le(0) &
                        (cohort.date_unregistration.isna() | cohort.date_unregistration.ge(28))]
    cohort = cohort[KEY + ["final_result"]].reset_index(drop=True)
    cohort["target"] = cohort.final_result.map(TARGET).astype(int)
    submissions = submissions.merge(assignments, on="id_assessment", validate="many_to_one")
    train_ids, test_ids = next(GroupShuffleSplit(n_splits=1, test_size=0.2, random_state=SEED)
                               .split(cohort, groups=cohort.id_student))
    assert set(cohort.iloc[train_ids].id_student).isdisjoint(cohort.iloc[test_ids].id_student)
    split = cohort[KEY].assign(split="train")
    split.loc[test_ids, "split"] = "test"
    split.to_csv(ROOT / "evaluation/risk_split.csv", index=False)
    from xgboost import XGBClassifier

    features = RISK_FEATURES
    results, predictions = [], []
    for cutoff in (14, 28):
        window = build_window(cohort, activity, submissions, cutoff)
        inputs = window[features]
        estimators = {
            "Logistic Regression": make_pipeline(StandardScaler(), LogisticRegression(max_iter=500)),
            "Random Forest": RandomForestClassifier(n_estimators=150, min_samples_leaf=10,
                                                     random_state=SEED, n_jobs=2),
            "XGBoost": XGBClassifier(n_estimators=150, max_depth=4, random_state=SEED, n_jobs=2),
        }
        for name, model in estimators.items():
            model.fit(inputs.iloc[train_ids], window.target.iloc[train_ids])
            test = window.iloc[test_ids][KEY + ["target"] + features].copy()
            test["probability"] = model.predict_proba(inputs.iloc[test_ids])[:, 1]
            predictions.append(test.assign(model=name, window=cutoff))
            results.append({"model": name, "window": cutoff, **metrics(test.target, test.probability)})
            joblib.dump(model, ROOT / f"models/risk_{cutoff}_{name.replace(' ', '_')}.joblib")
    pd.DataFrame(results).to_csv(ROOT / "evaluation/risk_metrics.csv", index=False)
    pd.concat(predictions).to_csv(ROOT / "evaluation/risk_predictions.csv", index=False)
    with open(archive, "rb") as source:
        digest = hashlib.file_digest(source, "sha256").hexdigest()
    (ROOT / "evaluation/risk_run.json").write_text(json.dumps({
        "seed": SEED, "archive_sha256": digest, "enrollments": len(cohort),
        "students": int(cohort.id_student.nunique()), "train_enrollments": len(train_ids),
        "test_enrollments": len(test_ids), "start_of_course_registered": True,
        "cutoffs_exclusive": [14, 28], "source": "https://doi.org/10.24432/C5KK69",
    }, indent=2))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--archive", default=ROOT / "data/oulad.zip")
    train(parser.parse_args().archive)
