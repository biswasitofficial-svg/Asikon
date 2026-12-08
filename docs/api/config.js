const { config, send } = require("../lib/cloud.cjs");
module.exports = async function handler(req, res) {
  if (req.method !== "GET")
    return send(res, 405, { error: "Method not allowed." });
  try {
    const { url, key } = config();
    return send(res, 200, {
      supabaseUrl: url,
      supabaseKey: key,
      configured: true,
    });
  } catch {
    return send(res, 200, { configured: false });
  }
};
