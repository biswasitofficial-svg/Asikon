import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { scoreEarlySupport, EARLY_SUPPORT_MODEL_VERSION } from "../docs/lib/early-support-signal.mjs";

test("JavaScript OULAD scorer matches Python synthetic predictions within 1e-6", async()=>{
  const [modelText,fixtureText]=await Promise.all([
    readFile(new URL("../docs/assets/risk-28-logistic.json",import.meta.url),"utf8"),
    readFile(new URL("./early_support_fixtures.json",import.meta.url),"utf8"),
  ]);
  const model=JSON.parse(modelText),fixtures=JSON.parse(fixtureText);
  assert.equal(model.model_version,EARLY_SUPPORT_MODEL_VERSION);
  assert.equal(fixtures.synthetic_only,true);
  assert.deepEqual(model.feature_order,fixtures.feature_order);
  for(const item of fixtures.cases){
    const result=scoreEarlySupport(item.features,model);
    assert.ok(Math.abs(result.probability-item.probability)<=1e-6);
    assert.equal(result.offer,result.probability>=model.threshold);
  }
});

test("the exported model documents its UK source and Asikon validation limitation", async()=>{
  const model=JSON.parse(await readFile(new URL("../docs/assets/risk-28-logistic.json",import.meta.url),"utf8"));
  assert.match(model.training_note,/UK distance-learning/);
  assert.match(model.training_note,/NOT validated for Asikon/);
  assert.deepEqual(model.feature_order,["clicks","active_days","sites","submitted","last_submission_day"]);
});
