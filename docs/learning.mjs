export const materials = {
  'Fraction addition': {question:'What is 1/2 + 1/3? Enter a reduced fraction.',answer:'5/6',hint:'Rewrite both fractions in sixths, then add the numerators.'},
  'Decimal multiplication': {question:'What is 0.3 × 0.2? Enter a decimal.',answer:'0.06',hint:'Multiply 3 by 2, then place two decimal digits in the product.'}
};
export function correctAnswer(topic, input) {return input.trim().replaceAll(' ','')===materials[topic]?.answer;}
export function mastery(attempts,topic) {
  let p=.3;
  for(const a of attempts.filter(a=>a.topic===topic)) {
    const pred=p*.9+(1-p)*.2;
    const posterior=a.correct?p*.9/pred:p*.1/(1-pred);
    p=posterior+(1-posterior)*.1;
  }
  return p;
}
export function weakTopics(attempts){
  return Object.keys(materials).filter(topic=>{
    const previous=attempts.filter(a=>a.topic===topic); return previous.length&&!previous.at(-1).correct;
  });
}
