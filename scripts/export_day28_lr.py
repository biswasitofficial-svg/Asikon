"""Export the already-trained OULAD day-28 Logistic Regression; never fits or retrains."""
import json
from pathlib import Path
import joblib

ROOT=Path(__file__).resolve().parents[1]
# Set MODEL_PATH to the existing committed day-28 LR artifact path.
import os
source=ROOT/os.environ["MODEL_PATH"]
model=joblib.load(source)
scaler=getattr(model,"scaler_",None)
if scaler is None and hasattr(model,"named_steps"):
    scaler=model.named_steps.get("scaler")
classifier=model.named_steps.get("model") if hasattr(model,"named_steps") else model
if not hasattr(classifier,"coef_"):
    raise TypeError("MODEL_PATH must identify the existing fitted day-28 Logistic Regression artifact")
if scaler is None or not hasattr(scaler,"mean_"):
    raise TypeError("The fitted scaler must be part of the existing artifact")
feature_order=list(getattr(model,"feature_names_in_",[]))
if not feature_order:
    feature_order=list(os.environ["FEATURE_ORDER"].split(","))
artifact={"source":"OULAD UK distance-learning benchmark","validated_for_asikon":False,
          "feature_order":feature_order,"coefficients":classifier.coef_[0].tolist(),
          "intercept":float(classifier.intercept_[0]),"scaler_mean":scaler.mean_.tolist(),
          "scaler_scale":scaler.scale_.tolist()}
(ROOT/"models/ou_lad_day28_logistic_regression.json").write_text(json.dumps(artifact,indent=2)+"\n")
