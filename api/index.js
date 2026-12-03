// Vercel entry point. The real Express app lives in server/server.js so the
// exact same code runs locally (`node server.js`) and in production here —
// this file just re-exports it for Vercel's Node.js runtime to invoke.
module.exports = require("../server/server.js");
