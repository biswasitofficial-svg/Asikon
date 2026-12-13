// Legacy CommonJS compatibility adapter. The Cloudflare Worker imports the ES module directly.
module.exports = {
  generateTutorReply: (options) =>
    import("../src/server/llm.mjs").then(({generateTutorReply}) =>
      generateTutorReply(options)
    ),
};
