const {
  send,
  cloud,
  authenticate,
  payload,
  errorResponse,
} = require("../lib/cloud.cjs");
module.exports = async function handler(req, res) {
  try {
    if (!["POST", "DELETE"].includes(req.method))
      return send(res, 405, { error: "Method not allowed." });
    const { token, user } = await authenticate(req);
    if (req.method === "DELETE") {
      if (payload(req).confirmation !== "DELETE")
        return send(res, 400, { error: "Type DELETE to confirm." });
      await cloud("/auth/v1/admin/users/" + user.id, {
        admin: true,
        method: "DELETE",
      });
      return send(res, 200, { deleted: true });
    }
    const body = payload(req);
    if (body.action === "daily-plan")
      return send(res, 200, {
        tasks: await cloud("/rest/v1/rpc/generate_daily_plan", {
          token,
          method: "POST",
          body: {},
        }),
      });
    if (body.action === "complete-checkin")
      return send(res, 200, {
        checkin: await cloud("/rest/v1/rpc/save_checkin", {
          token,
          method: "POST",
          body: {
            p_id: body.id,
            p_topic: body.topic_id || null,
            p_responses: body.responses,
            p_summary: body.summary,
            p_next_task: body.next_task,
            p_complete: true,
          },
        }),
      });
    return send(res, 400, { error: "Unknown student action." });
  } catch (error) {
    return errorResponse(res, error);
  }
};
