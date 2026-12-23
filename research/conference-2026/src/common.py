from pathlib import Path

import numpy as np
from sklearn.metrics import (
    accuracy_score, average_precision_score, brier_score_loss, f1_score,
    precision_score, recall_score, roc_auc_score,
)

ROOT = Path(__file__).resolve().parents[1]
SEED = 37


def metrics(y, probability):
    decision = np.asarray(probability) >= 0.5
    return {
        "n": len(y),
        "roc_auc": roc_auc_score(y, probability) if len(set(y)) > 1 else None,
        "pr_auc_ap": average_precision_score(y, probability) if len(set(y)) > 1 else None,
        "accuracy": accuracy_score(y, decision),
        "precision": precision_score(y, decision, zero_division=0),
        "recall": recall_score(y, decision, zero_division=0),
        "f1": f1_score(y, decision, zero_division=0),
        "brier": brier_score_loss(y, probability),
    }

