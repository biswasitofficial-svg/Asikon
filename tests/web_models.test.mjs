import assert from 'node:assert/strict';
import fs from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {evaluateRisk,validateRisk,features} from '../research/web-demo/risk.mjs';
import {correctAnswer,mastery,weakTopics} from '../research/web-demo/learning.mjs';
const models={};
for(const w of [14,28])models[w]=JSON.parse(gunzipSync(fs.readFileSync(new URL('../research/web-demo/assets/risk-'+w+'.json.gz',import.meta.url))));
const fixtures=JSON.parse(fs.readFileSync(new URL('./web_model_fixtures.json',import.meta.url)));
let error=0;
for(const {window,input,expected} of fixtures){
  assert(validateRisk({window,...Object.fromEntries(features.map((key,i)=>[key,input[i]]))}));
  const scores=evaluateRisk(models[window],input);
  for(const key of Object.keys(expected)){error=Math.max(error,Math.abs(scores[key]-expected[key]));assert(Math.abs(scores[key]-expected[key])<1e-5,key+' prediction mismatch');}
}
assert(!validateRisk({window:14,clicks:48,active_days:6,sites:8,submitted:1,last_submission_day:14}));
assert(!validateRisk({window:14,clicks:48,active_days:6,sites:8,submitted:0,last_submission_day:12}));
const topic='Fraction addition';assert(!correctAnswer(topic,'1/2'));assert(correctAnswer(topic,' 5 / 6 '));
const bad=[{topic,correct:false}];assert.deepEqual(weakTopics(bad),[topic]);assert(mastery(bad,topic)<.3);
const good=[...bad,{topic,correct:true}];assert.deepEqual(weakTopics(good),[]);assert(mastery(good,topic)>mastery(bad,topic));
console.log('Passed '+fixtures.length+' model parity cases, all three models each; maximum error '+error+'; BKT and follow-up tests passed.');
