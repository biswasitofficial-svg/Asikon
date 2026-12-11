"""Export the already-fitted OULAD day-28 Logistic Regression pipeline; never fits."""
import json, os
from pathlib import Path
import joblib
ROOT=Path(__file__).resolve().parents[1]
source=ROOT/os.environ.get("MODEL_PATH","models/risk_28_Logistic_Regression.joblib")
model=joblib.load(source)
if not hasattr(model,"named_steps"): raise TypeError("Expected the committed fitted sklearn pipeline")
scaler=next((step for step in model.named_steps.values() if hasattr(step,"mean_") and hasattr(step,"scale_")),None)
classifier=next((step for step in model.named_steps.values() if hasattr(step,"coef_") and hasattr(step,"intercept_")),None)
if scaler is None or classifier is None: raise TypeError("Pipeline must contain a fitted scaler and Logistic Regression")
feature_order=list(getattr(model,"feature_names_in_",[]))
if not feature_order: feature_order=os.environ.get("FEATURE_ORDER","clicks,active_days,sites,submitted,last_submission_day").split(",")
if not(len(feature_order)==len(scaler.mean_)==len(scaler.scale_)==len(classifier.coef_[0])): raise ValueError("Feature order and fitted model dimensions do not match")
artifact={"source":"OULAD UK distance-learning benchmark","validated_for_asikon":False,"window_days":28,
 "feature_order":feature_order,"coefficients":classifier.coef_[0].tolist(),"intercept":float(classifier.intercept_[0]),
 "scaler_mean":scaler.mean_.tolist(),"scaler_scale":scaler.scale_.tolist()}
(ROOT/"models/ou_lad_day28_logistic_regression.json").write_text(json.dumps(artifact,indent=2)+"\n")
print("Exported frozen model only; no fitting performed.")
