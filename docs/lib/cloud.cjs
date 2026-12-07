const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function config() {
  const url = process.env.SUPABASE_URL;
  const key =
    process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY;
  if (!url || !key)
    throw Object.assign(new Error("Cloud accounts are not configured yet."), {
      status: 503,
    });
  return { url: url.replace(/\/$/, ""), key };
}
function send(res, status, body) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  return res.status(status).json(body);
}
async function cloud(
  path,
  { token, method = "GET", body, admin = false } = {},
) {
  const { url, key } = config();
  const credential = admin ? process.env.SUPABASE_SERVICE_ROLE_KEY : token;
  if (admin && !credential)
    throw Object.assign(new Error("Account service is not configured."), {
      status: 503,
    });
  const response = await fetch(url + path, {
    method,
    headers: {
      apikey: admin ? credential : key,
      Authorization: `Bearer ${credential || key}`,
      "Content-Type": "application/json",
      Prefer: "return=representation",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok)
    throw Object.assign(
      new Error(data?.message || data?.msg || "The cloud request failed."),
      { status: response.status >= 500 ? 503 : response.status },
    );
  return data;
}
async function authenticate(req) {
  const token = (req.headers.authorization || "").match(/^Bearer (\S+)$/)?.[1];
  if (!token)
    throw Object.assign(new Error("Please sign in."), { status: 401 });
  const user = await cloud("/auth/v1/user", { token });
  if (!user?.id || !user.email_confirmed_at)
    throw Object.assign(new Error("Verify your email before continuing."), {
      status: 401,
    });
  return { token, user };
}
function payload(req) {
  const body =
    typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
  if (JSON.stringify(body).length > 20000)
    throw Object.assign(new Error("This request is too large."), {
      status: 413,
    });
  return body;
}
function errorResponse(res, error) {
  const status = Number.isInteger(error.status) ? error.status : 500;
  return send(res, status, {
    error:
      status >= 500
        ? "The service is temporarily unavailable. Please retry."
        : error.message,
  });
}
module.exports = {
  UUID,
  config,
  send,
  cloud,
  authenticate,
  payload,
  errorResponse,
};
