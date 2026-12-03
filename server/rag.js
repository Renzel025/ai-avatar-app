// A minimal, real RAG (Retrieval-Augmented Generation) pipeline:
//   1. Load — read files from two folders under server/data/:
//        projects/  -> shown as "Projects" cards on the page AND retrievable
//        knowledge/ -> retrievable only (reference material, not displayed)
//      If projects/ is empty, fall back to the built-in example PROJECTS below.
//   2. Split — break the loaded text into paragraph-sized "chunks".
//   3. Embed — turn every chunk into a vector using a small local model.
//   4. Retrieve — when a question comes in, embed it too and compare against
//      every chunk's vector (from BOTH folders) with cosine similarity.
//   5. Augment — only the closest-matching chunk(s) get added to the prompt
//      sent to the LLM.
// No external API, no vector database — just files, an array, and some math,
// which is all RAG fundamentally is at small scale.

const fs = require("fs");
const path = require("path");

const PROJECTS_DIR = path.join(__dirname, "data", "projects");
const KNOWLEDGE_DIR = path.join(__dirname, "data", "knowledge");
const EMBEDDING_MODEL = "Xenova/all-MiniLM-L6-v2";
const RELEVANCE_THRESHOLD = 0.25; // below this, treat the question as unrelated to any chunk
const MAX_CHUNK_LENGTH = 800;
// The knowledge base splits into ~135 chunks, and short conversational
// questions ("how was it deployed?") score them almost flat — the spread
// between the best and tenth-best chunk is often under 0.05. Retrieving only a
// couple of chunks at that spread is close to arbitrary, and the chunk holding
// the answer routinely lands 5th or 7th while a lexical false friend takes the
// top slot. Send enough of the ranking that a near-miss still reaches the model.
const DEFAULT_TOP_K = 8;

// Used only when server/data/projects/ has no files yet — resume-derived
// placeholders so the pipeline has something real to retrieve against out of
// the box. Add your own .txt/.md/.docx files to server/data/projects/ to
// replace these with real project write-ups.
const PROJECTS = [
  {
    id: "ssl-automation",
    title: "SSL Certificate Automation",
    text:
      "Set up and renewed SSL certificates for company domains using Certbot on AWS EC2. " +
      "Tracked upcoming expiration dates and automated the renewal process to prevent " +
      "outages caused by expired certificates.",
  },
  {
    id: "vpn-provisioning",
    title: "VPN Server Provisioning on AWS",
    text:
      "Built scripts to spin up VPN servers on AWS EC2 virtual machines on demand, based on " +
      "requirements from the SRE team. Reduced manual setup time for secure remote access " +
      "into company infrastructure.",
  },
  {
    id: "monitoring-alerting",
    title: "Alerting & Monitoring Pipeline",
    text:
      "Connected AWS-based alerting (delivered via Telegram and Slack) with monitoring tools " +
      "including Grafana, Signoz, Cloudflare, and Alibaba Cloud, so the operations team could " +
      "react to infrastructure issues in real time.",
  },
  {
    id: "jenkins-deploys",
    title: "Jenkins Deployment Tracking",
    text:
      "Managed project version updates through Jenkins. After every deployment, checked the " +
      "console logs and confirmed the change had actually applied in the correct environment " +
      "before closing out the update.",
  },
  {
    id: "rdp-streaming",
    title: "Remote Desktop Streaming Configuration",
    text:
      "Configured RDP-based streams from backend to frontend for the company's product, and " +
      "oversaw scheduled maintenance windows to prevent configuration anomalies during updates.",
  },
];

// --- Load + split -----------------------------------------------------

async function readDocxText(filePath) {
  const mammoth = require("mammoth");
  const result = await mammoth.extractRawText({ path: filePath });
  return result.value;
}

function splitIntoParagraphs(text) {
  return text
    .split(/\n\s*\n/)
    .map((p) => p.replace(/[ \t]+/g, " ").trim())
    .filter((p) => p.length >= 30);
}

function splitLongParagraph(paragraph, maxLen = MAX_CHUNK_LENGTH) {
  if (paragraph.length <= maxLen) return [paragraph];
  const sentences = paragraph.split(/(?<=[.!?])\s+/);
  const chunks = [];
  let current = "";
  for (const sentence of sentences) {
    if (current && (current + " " + sentence).trim().length > maxLen) {
      chunks.push(current.trim());
      current = sentence;
    } else {
      current = (current + " " + sentence).trim();
    }
  }
  if (current) chunks.push(current.trim());
  return chunks;
}

/**
 * Paragraph-splitting alone can produce hundreds of tiny fragments out of
 * content with lots of short lines (e.g. HTML-derived text full of diagram
 * labels). Since every chunk costs one embedding call, glue adjacent small
 * paragraphs back together up to `maxLen` so we get far fewer, more
 * substantial chunks instead — cheaper to embed and better retrieval
 * context per chunk.
 */
function mergeParagraphsIntoChunks(paragraphs, maxLen = MAX_CHUNK_LENGTH) {
  const merged = [];
  let current = "";
  for (const p of paragraphs) {
    if (current && (current + "\n\n" + p).length > maxLen) {
      merged.push(current);
      current = p;
    } else {
      current = current ? `${current}\n\n${p}` : p;
    }
  }
  if (current) merged.push(current);
  return merged;
}

function humanizeFilename(name) {
  return name.replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Reads every .txt/.md/.docx file in `dir` as ONE item each — the whole
 * file's text, no paragraph splitting. This is for *display* (one Projects
 * card per file), as opposed to `loadChunksFromDir` below, which is for
 * *retrieval* (many small chunks per file). Mixing the two up is what causes
 * a single project to render as several duplicate-looking cards.
 */
async function loadWholeFilesFromDir(dir) {
  if (!fs.existsSync(dir)) return [];
  const files = fs.readdirSync(dir).filter((f) => /\.(txt|md|docx)$/i.test(f));
  const items = [];

  for (const file of files) {
    const filePath = path.join(dir, file);
    const ext = path.extname(file).toLowerCase();
    let text = (ext === ".docx" ? await readDocxText(filePath) : fs.readFileSync(filePath, "utf8")).trim();

    const baseName = path.basename(file, ext);
    let title = humanizeFilename(baseName);
    const h1 = text.match(/^#\s+(.+)$/m);
    if (h1 && text.indexOf(h1[0]) < 20) {
      title = h1[1].trim();
      text = text.slice(text.indexOf(h1[0]) + h1[0].length).trim();
    }

    items.push({ id: `project-${baseName}`, title, text });
  }

  return items;
}

/** Reads every .txt/.md/.docx file in `dir` and splits it into chunks. */
async function loadChunksFromDir(dir, idPrefix) {
  if (!fs.existsSync(dir)) return [];
  const files = fs.readdirSync(dir).filter((f) => /\.(txt|md|docx)$/i.test(f));
  const chunks = [];

  for (const file of files) {
    const filePath = path.join(dir, file);
    const ext = path.extname(file).toLowerCase();
    const rawText = ext === ".docx" ? await readDocxText(filePath) : fs.readFileSync(filePath, "utf8");

    const title = path.basename(file, ext);
    const paragraphs = splitIntoParagraphs(rawText).flatMap((p) => splitLongParagraph(p));
    const merged = mergeParagraphsIntoChunks(paragraphs);
    merged.forEach((text, i) => {
      const suffix = merged.length > 1 ? ` (part ${i + 1})` : "";
      chunks.push({ id: `${idPrefix}-${title}-${i}`, title: `${title}${suffix}`, text });
    });
  }

  return chunks;
}

let projectsSourcePromise = null;
/** Chunks shown as "Projects" on the page — files in server/data/projects/, else the built-in examples. */
function getProjectsSource() {
  if (!projectsSourcePromise) {
    projectsSourcePromise = loadChunksFromDir(PROJECTS_DIR, "project").then((fileChunks) => {
      if (fileChunks.length) {
        console.log(`[RAG] loaded ${fileChunks.length} project chunk(s) from server/data/projects/`);
        return fileChunks;
      }
      console.log("[RAG] server/data/projects/ is empty — using the built-in example projects");
      return PROJECTS;
    });
  }
  return projectsSourcePromise;
}

let knowledgeSourcePromise = null;
/** Chunks that are retrievable but NOT shown as Projects — reference material. */
function getKnowledgeSource() {
  if (!knowledgeSourcePromise) {
    knowledgeSourcePromise = loadChunksFromDir(KNOWLEDGE_DIR, "knowledge").then((fileChunks) => {
      if (fileChunks.length) {
        console.log(`[RAG] loaded ${fileChunks.length} knowledge chunk(s) from server/data/knowledge/`);
      }
      return fileChunks;
    });
  }
  return knowledgeSourcePromise;
}

// --- Embed + retrieve --------------------------------------------------

let embedderPromise = null;
async function getEmbedder() {
  if (!embedderPromise) {
    const { pipeline, env } = await import("@huggingface/transformers");
    // The library's default cache location lives inside its own node_modules
    // folder. That's writable on a normal machine, but on a serverless
    // platform (Vercel, AWS Lambda) the deployed function's filesystem is
    // read-only except for /tmp — writing the downloaded model there throws
    // ENOENT. /tmp is writable in both environments, so use it everywhere.
    env.cacheDir = "/tmp/transformers-cache";
    // q8 instead of the fp32 default: ~23MB of weights rather than ~90MB. On a
    // warm process that only saves a moment, but every Vercel cold start
    // re-downloads this model to /tmp before it can answer, and that download is
    // the bulk of the ~15s first request.
    embedderPromise = pipeline("feature-extraction", EMBEDDING_MODEL, { dtype: "q8" });
  }
  return embedderPromise;
}

async function embed(text) {
  const extractor = await getEmbedder();
  const output = await extractor(text, { pooling: "mean", normalize: true });
  return Array.from(output.data);
}

function cosineSimilarity(a, b) {
  // Both vectors are already L2-normalized (normalize: true above), so the
  // dot product alone equals the cosine similarity.
  let dot = 0;
  for (let i = 0; i < a.length; i++) dot += a[i] * b[i];
  return dot;
}

let indexPromise = null;
/** Embeds and indexes BOTH projects and knowledge chunks together, for retrieval. */
async function buildIndex() {
  if (!indexPromise) {
    indexPromise = (async () => {
      const [projects, knowledge] = await Promise.all([getProjectsSource(), getKnowledgeSource()]);
      const source = [...projects, ...knowledge];
      const indexed = [];
      for (const chunk of source) {
        const vector = await embed(`${chunk.title}. ${chunk.text}`);
        indexed.push({ ...chunk, vector });
      }
      return indexed;
    })();
  }
  return indexPromise;
}

/** Returns the top-K chunks (from projects + knowledge) most semantically similar to `query`. */
async function retrieveRelevantProjects(query, topK = DEFAULT_TOP_K) {
  const index = await buildIndex();
  const queryVector = await embed(query);

  const scored = index
    .map((c) => ({ id: c.id, title: c.title, text: c.text, score: cosineSimilarity(queryVector, c.vector) }))
    .sort((a, b) => b.score - a.score);

  return scored.filter((c) => c.score >= RELEVANCE_THRESHOLD).slice(0, topK);
}

let projectsDisplaySourcePromise = null;
/** One item per file (not per chunk) — this is what the Projects section renders. */
function getProjectsDisplaySource() {
  if (!projectsDisplaySourcePromise) {
    projectsDisplaySourcePromise = loadWholeFilesFromDir(PROJECTS_DIR).then((items) => (items.length ? items : PROJECTS));
  }
  return projectsDisplaySourcePromise;
}

async function listProjects() {
  const source = await getProjectsDisplaySource();
  return source.map(({ id, title, text }) => ({ id, title, text }));
}

module.exports = { retrieveRelevantProjects, listProjects, buildIndex, RELEVANCE_THRESHOLD };
