"""Render evaluation figures from saved out-of-sample predictions."""
import matplotlib
matplotlib.use("Agg")

import matplotlib.pyplot as plt
from matplotlib.patches import FancyBboxPatch
import pandas as pd
from sklearn.metrics import ConfusionMatrixDisplay, PrecisionRecallDisplay, RocCurveDisplay

from src.common import ROOT


def evaluation_figures():
    for track in ("kt", "risk"):
        predictions = pd.read_csv(ROOT / f"evaluation/{track}_predictions.csv")
        grouping = "model" if track == "kt" else ["window", "model"]
        for name, display in (("roc", RocCurveDisplay), ("pr", PrecisionRecallDisplay)):
            fig, ax = plt.subplots(figsize=(8, 5))
            for key, rows in predictions.groupby(grouping):
                label = key if track == "kt" else f"Day {key[0]} · {key[1]}"
                display.from_predictions(rows.target, rows.probability, name=label, ax=ax)
            ax.set_title("CoMTA · grouped cross-validation" if track == "kt"
                         else "OULAD · matched test cohort")
            fig.tight_layout()
            fig.savefig(ROOT / f"figures/{track}_{name}.png", dpi=170)
            plt.close(fig)
        if track == "risk":
            fig, axes = plt.subplots(2, 3, figsize=(10, 6))
            for ax, ((window, model), rows) in zip(axes.flat, predictions.groupby(grouping)):
                ConfusionMatrixDisplay.from_predictions(rows.target, rows.probability.ge(0.5),
                                                        ax=ax, colorbar=False, cmap="Greens")
                ax.set_title(f"Day {window} · {model}", fontsize=9)
            fig.tight_layout()
            fig.savefig(ROOT / "figures/risk_confusion.png", dpi=170)
            plt.close(fig)


def architecture():
    fig, ax = plt.subplots(figsize=(11, 4.1))
    ax.set(xlim=(0, 11), ylim=(0, 4))
    ax.axis("off")
    boxes = [(0.2, 2.55, "CoMTA dialogues\nKnowledge tracing"), (0.2, 0.95, "OULAD activity\nEarly risk prediction"),
             (3.25, 1.75, "Synthetic demo profile\nSeparate data provenance"),
             (6.2, 1.75, "Proactive feedback\nGrounded practice"),
             (8.95, 2.55, "Simulated check-in\nRepeat weak topics"),
             (8.95, 0.95, "Teacher rubric\nReview log")]
    for x, y, label in boxes:
        width = 1.85 if x >= 8.95 else 2.35
        ax.add_patch(FancyBboxPatch((x, y), width, 0.75, boxstyle="round,pad=0.06",
                                    facecolor="#e3f1ed", edgecolor="#186758"))
        ax.text(x + width / 2, y + 0.375, label, ha="center", va="center", fontsize=10)
    for a, b in [((2.6, 2.92), (3.18, 2.2)), ((2.6, 1.32), (3.18, 1.99)),
                 ((5.66, 2.12), (6.13, 2.12)), ((8.6, 2.25), (8.9, 2.9)),
                 ((8.6, 2.02), (8.9, 1.34))]:
        ax.annotate("", b, a, arrowprops={"arrowstyle": "->", "color": "#186758"})
    fig.savefig(ROOT / "figures/architecture.png", dpi=170, bbox_inches="tight")
    plt.close(fig)


if __name__ == "__main__":
    evaluation_figures()
    architecture()
