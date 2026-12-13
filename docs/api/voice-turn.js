const {send,authenticate,payload}=require("../lib/cloud.cjs");
const workerUrl=()=>String(process.env.ASIKON_AI_WORKER_URL||"https://asikon.asikon.workers.dev").replace(/\/+$/,"");
module.exports=async function handler(req,res){
 try {
  if(req.method!=="POST") return send(res,405,{error:"Method not allowed."});
  const {token}=await authenticate(req);
  const body=payload(req);
  const response=await fetch(workerUrl()+"/api/voice-turn",{
   method:"POST",
   headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},
   body:JSON.stringify(body),
   cache:"no-store",
   signal:AbortSignal.timeout(45000)
  });
  const result=await response.json().catch(()=>({error:"The voice tutor could not be reached."}));
  return send(res,response.status,result);
 } catch(error) {
  const status=Number.isInteger(error?.status)?error.status:503;
  return send(res,status,{error:status>=500?"The voice tutor is temporarily unavailable.":String(error.message||"Please sign in.")});
 }
};
