const {send,cloud,authenticate,payload,errorResponse}=require('../lib/cloud.cjs');
const STUDY_VERSION='asikon-study-v1';
module.exports=async(req,res)=>{
 try{
  if(!['GET','POST'].includes(req.method))return send(res,405,{error:'Method not allowed.'});
  const {token,user}=await authenticate(req);
  const profiles=await cloud('/rest/v1/asikon_profiles?id=eq.'+user.id+'&select=study_consent_at,study_consent_version,study_withdrawn_at',{token});
  const profile=profiles?.[0]||{};
  const open=process.env.RESEARCH_ETHICS_APPROVED==='true';
  if(req.method==='GET')return send(res,200,{open,consented:Boolean(profile.study_consent_at&&!profile.study_withdrawn_at),consent_version:profile.study_consent_version||null});
  const body=payload(req);
  if(body.consent!==true||body.version!==STUDY_VERSION)return send(res,400,{error:'Review the current study information before giving consent.'});
  if(!open)return send(res,403,{error:'Research enrollment is closed pending ethics approval. Your learning app remains available.'});
  if(!process.env.SUPABASE_SERVICE_ROLE_KEY)return send(res,503,{error:'Research consent service is not configured.'});
  await cloud('/rest/v1/rpc/asikon_set_study_consent',{admin:true,method:'POST',body:{p_user:user.id,p_version:STUDY_VERSION}});
  return send(res,200,{consented:true,consent_version:STUDY_VERSION});
 }catch(error){return errorResponse(res,error);}
};
