import {mastery, materials} from './learning.mjs';

export const modelNames={logistic:'Logistic Regression',forest:'Random Forest',boost:'XGBoost'};
export const rubric=['Weak-topic identification','Feedback relevance','Recommendation accuracy','Personalization to evidence','Safety and appropriateness'];
export const references={
  'Fraction addition':'https://www.khanacademy.org/math/arithmetic/fraction-arithmetic',
  'Decimal multiplication':'https://www.khanacademy.org/math/arithmetic/arith-decimals'
};
export const syntheticProfile='DEMO DATA · Synthetic profile';
export function selectRisk(profile){
  if(profile.researchRisk && Number.isFinite(profile.researchRisk.probability))return profile.researchRisk;
  const latest=Object.keys(profile.risks||{}).filter(w=>Number.isFinite(profile.risks[w]?.logistic)).sort((a,b)=>Number(b)-Number(a))[0];
  return latest?{model:'logistic',window:Number(latest),probability:profile.risks[latest].logistic,source:'OULAD-trained model · illustrative input'}:null;
}
export function knowledge(profile){
  return Object.keys(materials).map(topic=>{
    const records=(profile.attemptLog||[]).filter(a=>a.topic===topic&&typeof a.correct==='boolean');
    const summary=(profile.topics||[]).find(a=>a.topic===topic);
    // An older profile with no event history is not assigned fabricated previous responses.
    return {topic,attempts:records.length,mastery:records.length?mastery(records,topic):null,weak:Boolean(summary?.needs_practice||(!summary&&records.length&&!records.at(-1).correct))};
  });
}
export function feedback(profile){
  const concepts=knowledge(profile),weak=concepts.filter(c=>c.weak);
  const risk=selectRisk(profile),band=risk?(risk.probability>=0.5?'higher':'lower'):'unknown';
  const items=weak.map(c=>({topic:c.topic,task:materials[c.topic].hint,source:references[c.topic]}));
  let task,reason,check,next;
  if(weak.length){
    task='Practice '+weak[0].topic.toLowerCase()+'. '+materials[weak[0].topic].hint;
    reason='The latest available practice evidence indicates a concept to revisit.';
    if(band==='higher')reason+=' The selected model estimate is at or above the illustrative 0.50 threshold; combine guided practice with a planning check-in.';
    else if(band==='unknown')reason+=' No risk estimate is available; no risk warning is inferred.';
    check='Answer the authored question and record the result at the next check-in.';
    next='If correct, remove the topic from the follow-up list; otherwise revisit the same concept.';
  }else if(band==='higher'){
    task='Make a short study plan and review the most difficult course material.';
    reason='No clear weak topic is recorded, but the selected example risk estimate is at or above the illustrative 0.50 threshold.';
    check='Review whether the planned study task was completed; consider human teacher support.';
    next='Revisit progress at the next check-in and revise the task with the learner.';
  }else if(band==='lower'){
    task='Complete a short maintenance or extension exercise.';
    reason='No current follow-up topic and the selected example estimate is below the illustrative 0.50 threshold.';
    check='Complete a practice question and review correctness.';
    next='Continue maintenance if successful; add targeted practice if a new gap appears.';
  }else{
    task='Complete a short practice question to establish a learning baseline.';
    reason='There is no known current follow-up topic and no selected risk estimate; absence of evidence is not evidence of mastery.';
    check='Submit an answer to the authored practice question.';
    next='Use the answer to determine the next targeted task.';
  }
  const payload={profile:syntheticProfile,concepts,weak:weak.map(c=>c.topic),risk,band,items,task,reason,check,next,evidenceSources:['Authored practice events',...(risk?['OULAD trained model using demo inputs']:[])]};
  // Stable identifier for the current synthetic report, not an identity or security hash.
  const serialized=JSON.stringify(payload);let hash=2166136261;
  for(const ch of serialized){hash^=ch.charCodeAt(0);hash=Math.imul(hash,16777619);}
  return {...payload,id:'demo-'+(hash>>>0).toString(16).padStart(8,'0')};
}
export function makeReview(report,scores,comment='',at=new Date().toISOString()){
  if(rubric.some(k=>!Number.isInteger(scores[k])||scores[k]<0||scores[k]>2))throw Error('Each rubric criterion must be an integer from 0 to 2.');
  const values=Object.fromEntries(rubric.map(k=>[k,scores[k]]));
  return {reportId:report.id,scores:values,total:Object.values(values).reduce((a,b)=>a+b,0),comment:String(comment).trim().slice(0,500),at,verification:'Local test only · not verified'};
}
export function taskRecord(report,at=new Date().toISOString()){return {id:report.id,task:report.task,reason:report.reason,check:report.check,next:report.next,stage:'Not started',at};}
