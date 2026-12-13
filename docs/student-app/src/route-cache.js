// Memory only; callers clear on account changes and successful mutations.
export function createRouteCache(load, {now=()=>Date.now(),maxAge=180000}={}) {
 const records=new Map(),pending=new Map();let epoch=0;
 const key=(route,limit)=>route+":"+limit;
 return {
  peek(route,limit=200) {const entry=records.get(key(route,limit));return entry&&now()-entry.at<maxAge?entry.value:null;},
  get(route,limit=200) {
   const cached=this.peek(route,limit);if(cached)return Promise.resolve(cached);
   const name=key(route,limit);if(pending.has(name))return pending.get(name);
   const generation=epoch;
   const promise=Promise.resolve().then(()=>load({route,limit})).then(value=>{
    if(generation===epoch)records.set(name,{value,at:now()});return value;
   }).finally(()=>{if(generation===epoch)pending.delete(name);});
   pending.set(name,promise);return promise;
  },
  clear() {++epoch;records.clear();pending.clear();}
 };
}
