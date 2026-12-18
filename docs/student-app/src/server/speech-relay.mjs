// One short-lived test relay. No question, audio, or credentials are written to storage.
const tooBusy=()=>new Response(null,{status:503});
const cleanHeaders={"Cache-Control":"no-store","Content-Type":"audio/mpeg"};
const uid=/^[0-9a-f-]{36}$/i;
export class AsikonSpeechRelay {
  constructor() {
    this.jobs=new Map();
    this.lastRunner=0;
  }
  async fetch(request) {
    const p=new URL(request.url).pathname;
    if(!["POST"].includes(request.method))return new Response(null,{status:405});

    if(p==="/claim") {
      this.lastRunner=Date.now();
      for(const [id,job] of this.jobs){
        if(!job.claimed){
          job.claimed=true;
          return Response.json({id,voice:job.voice,text:job.text},{headers:{"Cache-Control":"no-store"}});
        }
      }
      return new Response(null,{status:204,headers:{"Cache-Control":"no-store"}});
    }

    if(p==="/submit") {
      if(Date.now()-this.lastRunner>9000||this.jobs.size>=2)return tooBusy();
      let body;
      try{body=await request.json();}catch{return new Response(null,{status:400});}
      if(!["meenu","nila"].includes(body?.voice)||typeof body.text!=="string"||!body.text.trim()||[...body.text].length>600){
        return new Response(null,{status:400});
      }
      const id=crypto.randomUUID();
      return new Promise(resolve=>{
        const timer=setTimeout(()=>{
          this.jobs.delete(id);resolve(tooBusy());
        },15000);
        this.jobs.set(id,{voice:body.voice,text:body.text,claimed:false,complete:response=>{
          clearTimeout(timer);this.jobs.delete(id);resolve(response);
        }});
      });
    }

    const parts=p.match(/^\/(deliver|fail)\/([0-9a-f-]{36})$/i);
    if(!parts||!uid.test(parts[2]))return new Response(null,{status:404});
    const job=this.jobs.get(parts[2]);
    if(!job?.claimed)return new Response(null,{status:404});
    if(parts[1]==="fail"){job.complete(tooBusy());return new Response(null,{status:204});}
    if(!/^audio\/mpeg(?:;|$)/i.test(request.headers.get("Content-Type")||"")||!request.body){
      job.complete(tooBusy());return new Response(null,{status:400});
    }
    const reader=request.body.getReader();
    let size=0;
    const chunks=[];
    try{
      for(;;){
        const {value,done}=await reader.read();
        if(done)break;
        size+=value.byteLength;
        if(size>524288){await reader.cancel();job.complete(tooBusy());return new Response(null,{status:413});}
        chunks.push(value);
      }
    }catch{job.complete(tooBusy());return new Response(null,{status:400});}
    finally{reader.releaseLock();}
    if(size<12){job.complete(tooBusy());return new Response(null,{status:400});}
    const clip=new Uint8Array(size);
    let offset=0;
    for(const chunk of chunks){clip.set(chunk,offset);offset+=chunk.byteLength;}
    if(!((clip[0]===73&&clip[1]===68&&clip[2]===51)||(clip[0]===255&&(clip[1]&224)===224))){
      job.complete(tooBusy());return new Response(null,{status:400});
    }
    job.complete(new Response(clip,{headers:cleanHeaders}));
    return new Response(null,{status:204});
  }
}
