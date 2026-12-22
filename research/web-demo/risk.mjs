export const features = ['clicks','active_days','sites','submitted','last_submission_day'];
const sigmoid = x => 1 / (1 + Math.exp(-x));
function treeValue(nodes, x, inclusive) {
  let node = nodes[0];
  while(node.length !== 1) {
    const [f,cut,left,right] = node;
    node = nodes[(inclusive ? Math.fround(x[f]) <= cut : Math.fround(x[f]) < cut) ? left : right];
  }
  return node[0];
}
export function evaluateRisk(model, x) {
  const l = model.logistic;
  const logistic = sigmoid(l.intercept + x.reduce((z,v,i)=>z+(v-l.mean[i])/l.scale[i]*l.coef[i],0));
  const forest = model.forest.reduce((s,t)=>s+treeValue(t,x,true),0)/model.forest.length;
  const b = model.boost;
  const boost = sigmoid(Math.log(b.base/(1-b.base))+b.trees.reduce((s,t)=>s+treeValue(t,x,false),0));
  return {logistic,forest,boost};
}
export function validateRisk(fields) {
  const {window,clicks,active_days,sites,submitted,last_submission_day}=fields;
  // OULAD VLE records have positive click counts. Observed active days and
  // distinct sites cannot exceed clicks; zero activity implies all three zero.
  const consistent = clicks===0 ? active_days===0&&sites===0 : active_days>0&&sites>0&&active_days<=clicks&&sites<=clicks;
  return consistent && [14,28].includes(window) && features.every(k=>Number.isInteger(fields[k])) && clicks>=0 && clicks<=10000000 && active_days>=0 && active_days<=window && sites>=0 && sites<=10000 && submitted>=0 && submitted<=1000 && last_submission_day>=-1 && last_submission_day<window && (submitted===0)===(last_submission_day===-1);
}
const loaded = new Map();
export async function getModel(window) {
  if(loaded.has(window)) return loaded.get(window);
  const res = await fetch(new URL('./assets/risk-'+window+'.json.gz', import.meta.url));
  if(!res.ok) throw new Error('Could not load model. Check your connection and try again.');
  let bytes = new Uint8Array(await res.arrayBuffer());
  if(bytes[0]===31 && bytes[1]===139) {
    if(!globalThis.DecompressionStream) throw new Error('A current browser with gzip support is required for model inference.');
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  }
  const model=JSON.parse(new TextDecoder().decode(bytes));
  loaded.set(window,model);
  return model;
}
