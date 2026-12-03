const path = require("path");
const express = require("express");
const Groq = require("groq-sdk");
const Anthropic = require("@anthropic-ai/sdk");
const { retrieveRelevantProjects, listProjects, buildIndex, RELEVANCE_THRESHOLD } = require("./rag");

const app = express();

// Both SDKs throw from their constructor when no credential is present, which
// would kill the process at import time and take the static site down with it.
// A missing key should only cost us that one provider, so construction is
// guarded and the survivors are what `generate()` gets to try.
function makeClient(label, build) {
  try {
    return build();
  } catch (err) {
    console.warn("[LLM] %s unavailable: %s", label, err.message);
    return null;
  }
}

// Two credential shapes, both read straight from the environment by the SDK:
//   ANTHROPIC_API_KEY    sk-ant-api...  Console key, billed as API usage, x-api-key auth
//   ANTHROPIC_AUTH_TOKEN sk-ant-oat...  long-lived OAuth token from `claude setup-token`,
//                                       billed to the Claude subscription, Bearer auth
// The OAuth path additionally needs a beta header that the API-key path must not
// send, so it is only attached when a token is present and no key overrides it.
const usingOAuth = Boolean(process.env.ANTHROPIC_AUTH_TOKEN) && !process.env.ANTHROPIC_API_KEY;
const anthropic = makeClient("Anthropic", () =>
  new Anthropic(usingOAuth ? { defaultHeaders: { "anthropic-beta": "oauth-2025-04-20" } } : {})
);
const CLAUDE_MODEL = process.env.ANTHROPIC_MODEL || "claude-opus-5";

console.log("[LLM] Claude auth: %s", process.env.ANTHROPIC_API_KEY ? "API key" : usingOAuth ? "OAuth token" : "none");

const groq = makeClient("Groq", () => new Groq());
const GROQ_MODEL = process.env.GROQ_MODEL || "llama-3.3-70b-versatile";

// Hosted text-to-speech. Browser voices only exist on the visitor's own
// machine, so a Mac-only robot voice is no use for a public assistant — this
// gives every visitor the same voice. Entirely optional: with no key set the
// page falls back to speechSynthesis and nothing else changes.
const TTS_KEY = process.env.ELEVENLABS_API_KEY;
const TTS_VOICE = process.env.ELEVENLABS_VOICE_ID;
const TTS_MODEL = process.env.ELEVENLABS_MODEL || "eleven_turbo_v2_5";
const TTS_TIMEOUT_MS = 8000;

async function synthesise(text) {
  if (!TTS_KEY || !TTS_VOICE || !text) return null;

  // A slow voice service must never hold up the answer the user can already read.
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TTS_TIMEOUT_MS);
  try {
    const res = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(TTS_VOICE)}`,
      {
        method: "POST",
        headers: {
          "xi-api-key": TTS_KEY,
          "Content-Type": "application/json",
          Accept: "audio/mpeg",
        },
        body: JSON.stringify({
          text,
          model_id: TTS_MODEL,
          voice_settings: { stability: 0.45, similarity_boost: 0.8 },
        }),
        signal: abort.signal,
      }
    );

    if (!res.ok) {
      console.warn("[TTS] %s %s", res.status, (await res.text()).slice(0, 180));
      return null;
    }

    const buf = Buffer.from(await res.arrayBuffer());
    console.log("[TTS] %d KB via %s", Math.round(buf.length / 1024), TTS_MODEL);
    return `data:audio/mpeg;base64,${buf.toString("base64")}`;
  } catch (err) {
    console.warn("[TTS] failed:", err.name === "AbortError" ? "timed out" : err.message);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// Replies are spoken aloud by the browser, so they are deliberately short —
// this is a 1-3 sentence ceiling, not a cost-saving guess.
// Long enough to name every project on one line each; a list of six was being
// truncated at 300.
const MAX_REPLY_TOKENS = 450;

// Flipped on the first 401 so an unauthenticated deploy stops re-trying Claude.
let anthropicDisabled = false;

// Haiku 4.5 and Sonnet 4.5 reject `output_config.effort` outright; everything
// Opus 4.5+ and the 5-series accepts it.
const EFFORT_SUPPORTED = !/haiku|sonnet-4-5/i.test(CLAUDE_MODEL);

app.use(express.json({ limit: "200kb" }));
app.use(express.static(path.join(__dirname, "..", "public")));

const MAX_MESSAGE_LENGTH = 2000;
const MAX_PROFILE_LENGTH = 8000;
const MAX_HISTORY_TURNS = 8;

// Claude answers; Groq catches it if Claude can't. The two SDKs disagree on one
// thing that matters here: Groq takes the system prompt as messages[0], Anthropic
// takes it as a separate top-level field. Everything after this function sees a
// single reply string, whichever provider produced it.
//
// Anthropic also offers a server-side `fallbacks` parameter for refusals. It is
// deliberately not used: this chain already ends in a different provider, and a
// rejected beta flag would 400 every request into Groq without ever saying why.
async function generate(systemPrompt, cleanHistory, message) {
  const chatMessages = [...cleanHistory, { role: "user", content: message }];

  if (anthropic && !anthropicDisabled) {
    try {
      const response = await anthropic.messages.create({
        model: CLAUDE_MODEL,
        max_tokens: MAX_REPLY_TOKENS,
        system: systemPrompt,
        messages: chatMessages,
        // Grounded 1-3 sentence answers over material already supplied, so low
        // effort keeps this snappy and cheap without costing accuracy. The
        // parameter is Opus/Sonnet-only — Haiku rejects the whole request with a
        // 400 rather than ignoring it, so it has to be omitted per model.
        ...(EFFORT_SUPPORTED ? { output_config: { effort: "low" } } : {}),
      });

      // A refusal is an HTTP 200, so it has to be checked before reading content.
      if (response.stop_reason === "refusal") {
        throw new Error(`refused (${response.stop_details?.category ?? "unknown"})`);
      }

      const reply = response.content
        .filter((block) => block.type === "text")
        .map((block) => block.text)
        .join("")
        .trim();

      if (reply) return { reply, provider: CLAUDE_MODEL };
      throw new Error("empty response");
    } catch (err) {
      // A 401 means there is no usable Anthropic credential in this environment
      // (e.g. deployed with no ANTHROPIC_API_KEY, since an `ant auth login`
      // profile exists only on a dev machine). That will not fix itself, so stop
      // paying a failed round-trip for it on every later request in this
      // container — retrying is only worth it for transient failures.
      if (err instanceof Anthropic.AuthenticationError) {
        anthropicDisabled = true;
        console.warn("[LLM] no Anthropic credential — using Groq for the rest of this container");
      } else {
        console.warn("[LLM] Claude failed (%s) — falling back to Groq", err.message);
      }
    }
  }

  if (groq) {
    const completion = await groq.chat.completions.create({
      model: GROQ_MODEL,
      max_tokens: MAX_REPLY_TOKENS,
      messages: [{ role: "system", content: systemPrompt }, ...chatMessages],
    });
    const reply = completion.choices?.[0]?.message?.content || "";
    return { reply, provider: GROQ_MODEL };
  }

  throw new Error("no LLM provider is configured");
}

app.post("/api/chat", async (req, res) => {
  const { profile, message, history } = req.body || {};

  if (typeof message !== "string" || !message.trim()) {
    return res.status(400).json({ error: "message is required" });
  }
  if (message.length > MAX_MESSAGE_LENGTH) {
    return res.status(400).json({ error: "message is too long" });
  }
  const profileText = typeof profile === "string" ? profile.slice(0, MAX_PROFILE_LENGTH) : "";

  const cleanHistory = Array.isArray(history)
    ? history
        .filter((turn) => turn && (turn.role === "user" || turn.role === "assistant") && typeof turn.content === "string")
        .slice(-MAX_HISTORY_TURNS)
        .map((turn) => ({ role: turn.role, content: turn.content.slice(0, MAX_MESSAGE_LENGTH) }))
    : [];

  // A follow-up like "what is this project?" or "how was it deployed?" carries
  // no topic of its own — the subject sits in the previous turn. Embedding the
  // bare message matches nothing, retrieval returns empty, and the model then
  // truthfully reports it has no facts on hand. Prepend the recent user turns
  // so the pronoun inherits whatever was being discussed.
  const retrievalQuery = [
    ...cleanHistory.filter((turn) => turn.role === "user").slice(-2).map((turn) => turn.content),
    message,
  ].join(" ");

  let relevantProjects = [];
  try {
    relevantProjects = await retrieveRelevantProjects(retrievalQuery);
  } catch (err) {
    console.error("RAG retrieval error:", err);
  }
  // Logged per request so a bad answer can be traced without redeploying: the
  // question as asked, the query actually embedded (they differ once history is
  // folded in), and every chunk's cosine score. A score near the 0.25 floor, or
  // an empty result, explains a vague answer far better than the reply text does.
  console.log("[RAG] asked    : %j", message);
  if (retrievalQuery !== message) {
    console.log("[RAG] embedded : %j", retrievalQuery);
  }
  if (relevantProjects.length) {
    console.log("[RAG] matched  : %d chunk(s), scores %s → %s",
      relevantProjects.length,
      relevantProjects[0].score.toFixed(3),
      relevantProjects[relevantProjects.length - 1].score.toFixed(3)
    );
    relevantProjects.forEach((p, i) => {
      console.log("[RAG]   %d. %s  %s", i + 1, p.score.toFixed(3), p.title);
    });
  } else {
    console.log("[RAG] matched  : NOTHING — every chunk scored below the %s threshold, so the model gets no project context", RELEVANCE_THRESHOLD);
  }

  // Retrieval only ever surfaces the highest-scoring chunks, so it can never
  // guarantee the model has seen *every* project — ask "what are his projects"
  // and it confidently lists the two it happened to receive. The titles are
  // cheap and deterministic, so send the full roster on every request and let
  // retrieval do what it's actually good at: supplying the detail.
  let projectRoster = [];
  try {
    projectRoster = (await listProjects()).map((p) => p.title).filter(Boolean);
  } catch (err) {
    console.error("Failed to list projects for the prompt:", err);
  }
  if (projectRoster.length) {
    console.log("[RAG] roster   : %d project(s)", projectRoster.length);
  }

  const systemPrompt = [
    "You are a talking avatar assistant embedded in a personal profile website.",
    "Answer using ONLY the material given below — do not invent details that aren't there.",
    "Everything below describes this same person and their own work: the profile and the",
    "retrieved project material are equally authoritative, so treat a fact found in the",
    "project material as a fact about the person. Never tell the user that something is",
    "missing from the profile when the project material below covers it.",
    "If neither section covers the answer, say you don't have that information.",
    "Keep replies short and conversational — 1-3 sentences — since they are read aloud by text-to-speech.",
    "One exception: when the question asks what projects, jobs, or skills there are, name every",
    "one you can find in the material below, a single short line each. Listing them all matters",
    "more than describing any one of them in depth — do not answer with just one example.",
    "If asked for the resume or CV, do NOT recite its contents. Reply in one short sentence",
    "that it can be downloaded, and stop — the page shows a download button beside your answer.",
    "Never dump contact details, education and full job history together as one block.",
    "Write plain sentences. No markdown, no asterisks, no bold, no headings — the reply is",
    "displayed as plain text and read aloud, so formatting characters are spoken literally.",
    "Do not include internal or system XML tags in your response.",
    "",
    "Facts about the person:",
    profileText || "(no profile information has been provided yet)",
    ...(projectRoster.length
      ? [
          "",
          "COMPLETE list of this person's projects. This list is exhaustive — there are no",
          "others. When asked what projects exist, name all of them, and never say a project",
          "might be missing or undocumented:",
          ...projectRoster.map((t, i) => `${i + 1}. ${t}`),
        ]
      : []),
    ...(relevantProjects.length
      ? [
          "",
          "Relevant project(s) retrieved for this question:",
          ...relevantProjects.map((p) => `- ${p.title}: ${p.text}`),
        ]
      : []),
  ].join("\n");

  try {
    const { reply, provider } = await generate(systemPrompt, cleanHistory, message);
    console.log("[LLM] answered by %s", provider);
    const audio = await synthesise(reply);
    return res.json(audio ? { reply, audio } : { reply });
  } catch (err) {
    console.error("LLM error — every provider failed:", err);
    return res.status(502).json({ error: "Failed to reach the AI model" });
  }
});

app.get("/api/projects", async (req, res) => {
  try {
    const projects = await listProjects();
    res.json({ projects });
  } catch (err) {
    console.error("Failed to list projects:", err);
    res.status(500).json({ error: "Failed to load projects" });
  }
});

// Warm the embedding index in the background so the first chat/projects
// request isn't stuck waiting on the model download + first embed pass.
buildIndex()
  .then(() => console.log("[RAG] index ready"))
  .catch((err) => console.error("[RAG] failed to build index:", err));

// Only bind to a port when run directly (`node server.js`) — a serverless
// platform (e.g. Vercel) imports `app` itself and invokes it per-request,
// it does not want us calling .listen().
if (require.main === module) {
  const PORT = process.env.PORT || 3000;
  app.listen(PORT, () => {
    console.log(`AI avatar server running on http://localhost:${PORT}`);
  });
}

module.exports = app;
