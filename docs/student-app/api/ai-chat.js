module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  try {
    const {default: worker} = await import("../worker.mjs");
    const headers = new Headers({"content-type":"application/json"});
    if (req.headers.authorization) headers.set("authorization", req.headers.authorization);
    const body = req.method === "POST"
      ? (typeof req.body === "string" ? req.body : JSON.stringify(req.body || {}))
      : undefined;
    const result = await worker.fetch(new Request("https://asikon.internal/api/ai-chat", {
      method:req.method, headers, body
    }), process.env);
    return res.status(result.status).json(await result.json());
  } catch {
    return res.status(503).json({error:"The AI tutor is temporarily unavailable. Please retry."});
  }
};
