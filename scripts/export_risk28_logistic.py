"""Export the existing OULAD day-28 Logistic Regression pipeline for inference only.

This script does not train, fit, tune or modify any model.
The exported model is UK distance-learning research and is NOT validated on Asikon users.
"""
import argparse
import json
from pathlib import Path

import joblib
import numpy as np

from src.common import ROOT
from src.risk import RISK_FEATURES

MODEL_PATH = ROOT / "models/risk_28_Logistic_Regression.joblib"
DEFAULT_OUTPUT = ROOT / "docs/assets/risk-28-logistic.json"
DEFAULT_FIXTURES = ROOT / "tests/early_support_fixtures.json"
MODEL_VERSION = "oulad-day28-logistic-v1"


def export(output=DEFAULT_OUTPUT, fixtures=DEFAULT_FIXTURES, check=False):
    pipeline = joblib.load(MODEL_PATH)
    scaler = next(step for _, step in pipeline.steps if hasattr(step, "mean_") and hasattr(step, "scale_"))
    classifier = next(step for _, step in pipeline.steps if hasattr(step, "coef_") and hasattr(step, "intercept_"))
    if classifier.coef_.shape != (1, len(RISK_FEATURES)):
        raise ValueError("Expected a binary logistic model with one coefficient per OULAD feature.")
    model = {
        "model_version": MODEL_VERSION,
        "model_type": "LogisticRegression",
        "source_dataset": "Open University Learning Analytics Dataset (OULAD), United Kingdom",
        "training_note": "Trained on UK distance-learning data. NOT validated for Asikon users. Do not show an individual risk label or score.",
        "feature_order": list(RISK_FEATURES),
        "scaler_mean": [float(x) for x in scaler.mean_],
        "scaler_scale": [float(x) for x in scaler.scale_],
        "coefficients": [float(x) for x in classifier.coef_[0]],
        "intercept": float(classifier.intercept_[0]),
        "threshold": 0.5,
        "window_days": 28,
        "feature_mapping_note": "Asikon activity is mapped to the first 28 tracked days after profile creation, or after activity tracking began for an existing profile. This proxy is unvalidated and is used only for a gentle optional revision offer.",
    }
    examples = [
        {"clicks": 0, "active_days": 0, "sites": 0, "submitted": 0, "last_submission_day": -1},
        {"clicks": 35, "active_days": 5, "sites": 3, "submitted": 1, "last_submission_day": 9},
        {"clicks": 180, "active_days": 14, "sites": 9, "submitted": 3, "last_submission_day": 22},
        {"clicks": 420, "active_days": 27, "sites": 18, "submitted": 7, "last_submission_day": 27},
    ]
    matrix = np.asarray([[row[key] for key in RISK_FEATURES] for row in examples], dtype=float)
    expected = pipeline.predict_proba(matrix)[:, 1]
    fixture_data = {
        "model_version": MODEL_VERSION,
        "synthetic_only": True,
        "feature_order": list(RISK_FEATURES),
        "cases": [
            {"features": row, "probability": float(probability)}
            for row, probability in zip(examples, expected)
        ],
    }
    output.parent.mkdir(parents=True, exist_ok=True)
    fixtures.parent.mkdir(parents=True, exist_ok=True)
    rendered_model = json.dumps(model, indent=2, sort_keys=True) + "\n"
    rendered_fixtures = json.dumps(fixture_data, indent=2, sort_keys=True) + "\n"
    if check:
        if not output.exists() or output.read_text() != rendered_model:
            raise SystemExit(f"{output} is stale; rerun scripts/export_risk28_logistic.py")
        if not fixtures.exists() or fixtures.read_text() != rendered_fixtures:
            raise SystemExit(f"{fixtures} is stale; rerun scripts/export_risk28_logistic.py")
        print("OULAD day-28 Logistic Regression JSON and synthetic fixtures are up to date.")
    else:
        output.write_text(rendered_model)
        fixtures.write_text(rendered_fixtures)
        print(f"Wrote {output}")
        print(f"Wrote {fixtures}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT)
    parser.add_argument("--fixtures", type=Path, default=DEFAULT_FIXTURES)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    export(args.output, args.fixtures, args.check)
