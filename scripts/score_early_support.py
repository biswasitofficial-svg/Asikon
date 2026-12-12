"""Reference scorer for the frozen OULAD Logistic Regression export; not validated for Asikon."""
import json, math, sys
from pathlib import Path
def score(features, artifact):
    z=[(float(features.get(k,0))-m)/s for k,m,s in zip(artifact["feature_order"],artifact["scaler_mean"],artifact["scaler_scale"])]
    logit=float(artifact["intercept"])+sum(v*c for v,c in zip(z,artifact["coefficients"]))
    return 1/(1+math.exp(-logit))
if __name__=="__main__":
    artifact=json.loads(Path(sys.argv[1]).read_text())
    features=json.loads(sys.argv[2])
    print(json.dumps({"probability":score(features,artifact),"validated_for_asikon":False}))
