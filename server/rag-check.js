// Dev tool — inspect what the RAG pipeline would feed the model for a question,
// without needing an API key or a deploy.
//
//   node server/rag-check.js "how was it deployed?"
//   node server/rag-check.js            # runs a default set of questions
//
// Chunks marked SENT are the ones that actually reach the model; everything
// below the cutoff was retrieved and ranked but discarded. If an answer exists
// in server/data/ but the bot claims not to know it, this is where you find out
// whether it ranked too low or never got indexed at all.

const fs = require("fs");
const path = require("path");
const { retrieveRelevantProjects } = require("./rag");

const TOP_K = 8; // keep in sync with DEFAULT_TOP_K in rag.js
const INSPECT_DEPTH = 15; // how far down the ranking to print

const DEFAULT_QUERIES = [
  "how was it deployed?",
  "what is the tech stack?",
  "how does it detect a P0?",
  "what does the overview builder do?",
];

function reportCorpus() {
  const dirs = ["projects", "knowledge"];
  console.log("CORPUS");
  for (const d of dirs) {
    const dir = path.join(__dirname, "data", d);
    if (!fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir).filter((f) => /\.(txt|md|docx)$/i.test(f))) {
      const bytes = fs.statSync(path.join(dir, f)).size;
      console.log(`  ${String(Math.round(bytes / 1024)).padStart(4)}KB  ${d}/${f}`);
    }
  }
  console.log("");
}

async function inspect(query) {
  const ranked = await retrieveRelevantProjects(query, INSPECT_DEPTH);

  console.log(`QUERY  ${query}`);
  if (!ranked.length) {
    console.log("  nothing cleared the relevance threshold — the model gets no context at all.\n");
    return;
  }

  const spread = ranked[0].score - ranked[Math.min(ranked.length, TOP_K) - 1].score;
  ranked.forEach((c, i) => {
    const mark = i < TOP_K ? "SENT " : "  -  ";
    console.log(`  ${mark} ${c.score.toFixed(3)}  ${c.title}`);
    console.log(`         ${c.text.slice(0, 100).replace(/\s+/g, " ")}…`);
  });
  console.log(`  spread across the sent chunks: ${spread.toFixed(3)}` + (spread < 0.05 ? "  (flat — ranking is weak signal here)" : ""));
  console.log("");
}

(async () => {
  const arg = process.argv.slice(2).join(" ").trim();
  reportCorpus();
  for (const q of arg ? [arg] : DEFAULT_QUERIES) await inspect(q);
})().catch((err) => {
  console.error("rag-check failed:", err.message);
  process.exit(1);
});
