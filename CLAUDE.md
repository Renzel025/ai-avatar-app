# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
# Run locally — serves the API *and* public/ on one port
cd server && npm start                 # http://localhost:3000
PORT=8080 npm start                    # different port
GROQ_MODEL=<model-id> npm start        # override the default llama-3.3-70b-versatile

# Get the API key onto this machine (writes .env, already ignored)
vercel env pull .env

# Inspect retrieval without an API key or a deploy
node server/rag-check.js "how was it deployed?"
node server/rag-check.js                # runs a default set of questions

# Pull text off a webpage into the knowledge base
cd server && node scrape-url.js <url> <output-name> [projects|knowledge]

# Deploy + watch production logs
vercel --prod
vercel logs --follow
```

There is no build, no lint, and no test suite — `start` is the only npm script.
Don't invent test commands; if verification is needed, run the server and hit
the endpoints, or use `rag-check.js` for the retrieval half.

**This is not a git repository.** Deleted files are unrecoverable. Prefer moving
files aside or adding them to `.vercelignore` over deleting them.

## Architecture

One Express app serves everything. `api/index.js` is four lines that re-export
`server/server.js`, so **the same code runs locally and on Vercel** — there is no
separate serverless handler to keep in sync. `vercel.json` rewrites `/api/*` to
that function and bundles `server/data/**` into it via `includeFiles`.

Request path for a chat turn (`server/server.js`):

1. Body gives `{ profile, message, history }`. The profile lives in the
   browser's `localStorage` and is sent per-request — the server stores nothing.
2. A **retrieval query** is built from the last two user turns *plus* the current
   message, then passed to `retrieveRelevantProjects`. This matters: a follow-up
   like "how was it deployed?" has no topic of its own, and embedding it alone
   retrieves nothing, which makes the bot claim it has no information.
3. Retrieved chunks are appended to the system prompt alongside the profile. The
   prompt explicitly states both sections describe the same person — without
   that, the model reports facts as "not in the profile" even when a retrieved
   chunk covers them.
4. Groq (`llama-3.3-70b-versatile`) generates; the browser speaks it via
   `speechSynthesis`.

### The RAG pipeline (`server/rag.js`)

Load → split → embed → retrieve → augment, all in one readable file. No vector
DB: 384-dimension vectors from `Xenova/all-MiniLM-L6-v2` running locally, held in
a plain array, compared by dot product (vectors are L2-normalized, so the dot
product *is* cosine similarity). Brute-force over ~150 chunks is the right call
at this scale.

Tuning constants at the top of the file:

- `RELEVANCE_THRESHOLD` (0.25) — below this a chunk is dropped entirely. When
  *everything* falls below it the model gets no project context at all, and the
  reply will be a truthful "I don't have that information."
- `DEFAULT_TOP_K` (8) — short questions score chunks almost flat (a 0.04 spread
  across the top ten is normal), so the ranking is weak signal and sending only
  two or three chunks is close to arbitrary.
- `MAX_CHUNK_LENGTH` (800) — paragraphs are split *and then adjacent small ones
  are merged back* up to this size, otherwise HTML-derived files produce hundreds
  of useless one-line fragments.

**`server/data/projects/` is loaded two different ways** and confusing them is
the classic bug here:

- `loadWholeFilesFromDir` → one item per *file*, for display. This is what
  `GET /api/projects` and the Projects cards render.
- `loadChunksFromDir` → many chunks per file, for retrieval.

Using the chunk loader for display renders one project as several duplicate
cards.

**The index is memoized in `indexPromise` and built once per process.** Editing
anything in `server/data/` has no effect until the server restarts. This applies
locally *and* explains why a Vercel cold start costs ~14s: the container
re-downloads the embedding model to `/tmp` and re-embeds every chunk before it
can answer. Warm requests are sub-second.

### Frontend (`public/`)

Plain HTML/CSS/JS, no framework or build step. Project cards are rendered by
`app.js` from `/api/projects`; two lookup tables there decorate them by matching
a substring against the project id:

- `PROJECT_LINKS` — buttons on a card. `href` may be an external URL; the
  renderer already sets `target="_blank"` and `rel="noopener"`.
- `PROJECT_STACK` — tech chips.

Card *body* text comes from the markdown file, not from these tables. Keep
project write-ups short (~130 words); the depth belongs in `knowledge/`.

## Working with `server/data/`

This directory ships inside the deployed function and the chat can quote
anything in it. Treat it as **public**, not as private notes.

- `projects/` — retrievable *and* rendered as a public card. One file per
  project.
- `knowledge/` — retrievable only, never displayed. Where detail belongs.
- `raw-docs/` (repo root, `.vercelignore`d) — unscrubbed Lark wiki exports kept
  as the source to re-derive from. These contain live credentials and
  spreadsheet tokens. **Never move a file from `raw-docs/` into `server/data/`
  without scrubbing it first.**

This content originates from an employer's internal wiki. Before adding anything
to `server/data/`, strip: colleague names and escalation contact lists, internal
group-chat names, `casinoplus.sg.larksuite.com` links and sheet tokens, and real
credentials. Placeholder-looking values are not always placeholders — a prior
import carried a working `ENCODER_USER`/`ENCODER_PASS` pair sitting next to
genuine `"your-app-secret-here"` templates.

`public/attachments/`, the three generated doc pages, and `raw-docs/` are all
excluded from deploys via `.vercelignore`; the files remain on disk for
reference.

## Debugging retrieval

`server/server.js` logs every retrieval: the question as asked, the query
actually embedded when history changed it, and each chunk's cosine score.
Rough bands from this corpus: **0.6+** is a solid hit, **0.3–0.4** is weak and
the model will hedge, and `matched: NOTHING` means no context reached it at all.
The first-to-last spread tells you whether ranking discriminated or just
shrugged.

Known weak spot: `knowledge/architecture.txt` is ~50KB of HTML-derived diagram
labels producing roughly 40% of all chunks. Those fragments score respectably on
almost any question while carrying little answerable prose, and they crowd out
better material. Pruning it is the highest-value remaining retrieval work.

## Orchestrator

Dont auto edit , let the user do it just guide well.
