export const EARLY_SUPPORT_MODEL_VERSION = "oulad-day28-logistic-v1";
export const EARLY_SUPPORT_THRESHOLD = 0.5;

export function scoreEarlySupport(features, model) {
  if (!features || !model || !Array.isArray(model.feature_order) ||
      !Array.isArray(model.scaler_mean) || !Array.isArray(model.scaler_scale) ||
      !Array.isArray(model.coefficients) ||
      model.feature_order.length !== model.coefficients.length ||
      model.feature_order.length !== model.scaler_mean.length ||
      model.feature_order.length !== model.scaler_scale.length) {
    throw new TypeError("The early-support model or feature vector is invalid.");
  }
  let logit = Number(model.intercept);
  model.feature_order.forEach((key, index) => {
    const value = Number(features[key]);
    const mean = Number(model.scaler_mean[index]);
    const scale = Number(model.scaler_scale[index]);
    if (!Number.isFinite(value) || !Number.isFinite(mean) || !Number.isFinite(scale) || scale <= 0) {
      throw new TypeError("Missing or invalid early-support feature: " + key);
    }
    logit += ((value - mean) / scale) * Number(model.coefficients[index]);
  });
  if (!Number.isFinite(logit)) throw new TypeError("The early-support score is not finite.");
  const probability = logit >= 0 ? 1 / (1 + Math.exp(-logit)) : Math.exp(logit) / (1 + Math.exp(logit));
  return { probability, offer: probability >= (Number(model.threshold) || EARLY_SUPPORT_THRESHOLD) };
}
