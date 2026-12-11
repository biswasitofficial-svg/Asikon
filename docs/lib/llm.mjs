const FRIENDLY = "দুঃখিত, এখন AI সেবা সাময়িকভাবে পাওয়া যাচ্ছে না। একটু পরে আবার চেষ্টা করুন। Sorry, the AI tutor is temporarily unavailable. Please try again shortly.";
const TIMEOUT_MS = 15000;
const DEFAULTS = { gemini: "", groq: "", "workers-ai": "", openai: "" };
function timeoutSignal() { return AbortSignal.timeout(TIMEOUT_MS); }
function contentText(data) {
  return data?.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("") ||
    data?.choices?.[0]?.message?.content || data?.output_text ||
    (data?.output || []).flatMap(x => x.content || []).filter(x => x.type === "output_text").map(x => x.text).join("\n") || "";
}
async function request(url, init) {
  const response = await fetch(url, { ...init, signal: timeoutSignal() });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error("LLM provider returned " + response.status);
    error.status = response.status;
    throw error;
  }
  const text = contentText(data).trim();
  if (!text) throw new Error("LLM provider returned an empty response");
  return text;
}
async function gemini({system,messages,maxTokens,env}) {
  if (!env.GEMINI_API_KEY) throw new Error("Gemini not configured");
  const model = env.GEMINI_MODEL;
  if (!model) throw new Error("GEMINI_MODEL is not configured");
  const contents = messages.map(m => ({ role: m.role === "assistant" ? "model" : "user", parts: [{text:String(m.content || "")}] }));
  const text = await request("https://generativelanguage.googleapis.com/v1beta/models/"+encodeURIComponent(model)+":generateContent?key="+encodeURIComponent(env.GEMINI_API_KEY), {
    method:"POST", headers:{"Content-Type":"application/json"},
    body:JSON.stringify({systemInstruction:{parts:[{text:system}]},contents,generationConfig:{maxOutputTokens:maxTokens}})
  });
  return {text,provider:"gemini",model};
}
async function groq({system,messages,maxTokens,env}) {
  if (!env.GROQ_API_KEY) throw new Error("Groq not configured");
  const model=env.GROQ_MODEL;
  if (!model) throw new Error("GROQ_MODEL is not configured");
  const text=await request("https://api.groq.com/openai/v1/chat/completions",{
    method:"POST",headers:{"Authorization":"Bearer "+env.GROQ_API_KEY,"Content-Type":"application/json"},
    body:JSON.stringify({model,messages:[{role:"system",content:system},...messages.map(m=>({role:m.role==="assistant"?"assistant":"user",content:String(m.content||"")}))],max_tokens:maxTokens})
  });
  return {text,provider:"groq",model};
}
async function workersAI({system,messages,maxTokens,env}) {
  if (!env.AI || !env.WORKERS_AI_MODEL) throw new Error("Workers AI binding/model not configured");
  let timer;
  const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>{const e=new Error("Workers AI timed out");e.name="TimeoutError";reject(e);},TIMEOUT_MS);});
  let result;
  try { result=await Promise.race([env.AI.run(env.WORKERS_AI_MODEL,{messages:[{role:"system",content:system},...messages],max_tokens:maxTokens}),timeout]); }
  finally { clearTimeout(timer); }
  const text=contentText({choices:[{message:{content:result?.response || result?.result?.response || ""}}]}).trim();
  if (!text) throw new Error("Workers AI returned an empty response");
  return {text,provider:"workers-ai",model:env.WORKERS_AI_MODEL};
}
async function openai({system,messages,maxTokens,env}) {
  if (!env.OPENAI_API_KEY) throw new Error("OpenAI not configured");
  const model=env.OPENAI_MODEL;
  if (!model) throw new Error("OPENAI_MODEL is not configured");
  const text=await request("https://api.openai.com/v1/responses",{
    method:"POST",headers:{"Authorization":"Bearer "+env.OPENAI_API_KEY,"Content-Type":"application/json"},
    body:JSON.stringify({model,instructions:system,input:messages,max_output_tokens:maxTokens})
  });
  return {text,provider:"openai",model};
}
const PROVIDERS={gemini,groq,"workers-ai":workersAI,openai};
export async function complete({system,messages,maxTokens=400,env=globalThis.process?.env || {}}) {
  const order=String(env.LLM_PROVIDERS || "gemini,groq,workers-ai").split(",").map(x=>x.trim().toLowerCase()).filter((x,i,a)=>PROVIDERS[x]&&a.indexOf(x)===i);
  if (env.OPENAI_API_KEY && !order.includes("openai")) order.push("openai");
  for (const name of order) {
    try { return await PROVIDERS[name]({system,messages:(messages||[]).slice(-8),maxTokens:Math.min(400,Math.max(1,Number(maxTokens)||400)),env}); }
    catch (error) {
      const retryable=error?.name==="TimeoutError"||error?.name==="AbortError"||error?.status===429||(error?.status>=500&&error?.status<=599);
      if (!retryable) continue;
    }
  }
  return {text:FRIENDLY,provider:"unavailable",model:"none"};
}
export { FRIENDLY };
