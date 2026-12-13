const {send,authenticate,payload}=require("../lib/cloud.cjs");
const workerUrl=()=>String(process.env.ASIKON_AI_WORKER_URL||"https://asikon.asikon.workers.dev").replace(/\/+$/,"");
module.exports=async function handler(req,res){
 try {
  if(!["GET","POST"].includes(req.method)) return send(res,405,{error:"Method not allowed."});
  const {token}=await authenticate(req);
  const body=req.method==="GET"?undefined:payload(req);
  const response=await fetch(workerUrl()+"/api/ai-chat",{
   method:req.method,
   headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},
   body:body===undefined?undefined:JSON.stringify(body),
   cache:"no-store",
   signal:AbortSignal.timeout(45000)
  });
  const result=await response.json().catch(()=>({error:"The AI service could not be reached."}));
  return send(res,response.status,result);
 } catch(error) {
  const status=Number.isInteger(error?.status)?error.status:503;
  return send(res,status,{error:status>=500?"The AI study service is temporarily unavailable. Your saved history and practice remain available.":String(error.message||"Please sign in.")});
 }
};
