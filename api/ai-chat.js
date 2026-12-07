const WINDOW_MS = 10 * 60 * 1000;
const MAX_REQUESTS = 18;
const buckets = new Map();

function json(res,status,payload) {
  res.setHeader('Content-Type','application/json; charset=utf-8');
  res.setHeader('Cache-Control','no-store, max-age=0');
  return res.status(status).json(payload);
}
function getClientKey(req) {
  const forwarded = req.headers['x-forwarded-for'];
  const realIp=req.headers['x-real-ip'];
  const forwardedIp=forwarded?String(forwarded).split(',').at(-1).trim():'';
  return String(realIp || forwardedIp || req.socket?.remoteAddress || 'unknown').slice(0,80);
}
function rateAllowed(key) {
  const now=Date.now(),current=buckets.get(key);
  if(!current||now-current.start>WINDOW_MS){buckets.set(key,{start:now,count:1});return true;}
  current.count+=1;return current.count<=MAX_REQUESTS;
}
function extractText(data) {
  if(typeof data.output_text==='string'&&data.output_text.trim())return data.output_text.trim();
  const parts=[];
  for(const item of data.output||[])for(const content of item.content||[])if(content.type==='output_text'&&content.text)parts.push(content.text);
  return parts.join('\n').trim();
}
module.exports = async function handler(req,res) {
  if(req.method==='GET')return json(res,200,{configured:Boolean(process.env.OPENAI_API_KEY)});
  if(req.method!=='POST'){res.setHeader('Allow','GET, POST');return json(res,405,{error:'Method not allowed.'});}
  if(!process.env.OPENAI_API_KEY)return json(res,503,{error:'AI tutor is not configured. Add OPENAI_API_KEY to the Asikon Vercel project environment variables.'});
  const key=getClientKey(req);
  if(!rateAllowed(key))return json(res,429,{error:'Too many requests. Please wait a few minutes and try again.'});
  try{
    const body=typeof req.body==='string'?JSON.parse(req.body||'{}'):req.body||{};
    if(JSON.stringify(body).length>20000)return json(res,413,{error:'The conversation is too large. Start a shorter chat and try again.'});
    if(!Array.isArray(body.messages)||body.messages.length===0)return json(res,400,{error:'Send at least one message.'});
    const messages=body.messages.slice(-12).filter(item=>item&&['user','assistant'].includes(item.role)&&typeof item.content==='string'&&item.content.trim().length>0&&item.content.length<=1500);
    if(!messages.length)return json(res,400,{error:'The message history is empty or invalid.'});
    if(messages.at(-1).role!=='user')return json(res,400,{error:'The latest message must be from the student.'});
    const openai=await fetch('https://api.openai.com/v1/responses',{
      method:'POST',
      headers:{'Authorization':`Bearer ${process.env.OPENAI_API_KEY}`,'Content-Type':'application/json'},
      body:JSON.stringify({
        model:process.env.OPENAI_MODEL||'gpt-4.1-mini',
        instructions:'You are Asikon, a supportive study tutor for students. Explain concepts clearly in small steps, use simple examples, ask guiding questions, and encourage independent understanding. Do not invent citations, grades, student records, or claims about the learner. If a request is ambiguous, ask one short clarifying question. For high-stakes academic decisions, explain limitations and recommend a qualified teacher. Keep responses focused and student-friendly.',
        input:messages,
        max_output_tokens:700
      })
    });
    const result=await openai.json().catch(()=>({}));
    if(!openai.ok)return json(res,502,{error:'The AI service could not complete this request. Please try again shortly.'});
    const reply=extractText(result);
    if(!reply)return json(res,502,{error:'The AI service returned an empty answer. Please try again.'});
    return json(res,200,{reply});
  }catch{
    return json(res,500,{error:'The AI tutor encountered an unexpected error. Please try again.'});
  }
};
