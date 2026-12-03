# AI Avatar

A talking robot-avatar chat UI. You fill in a profile (name + facts about yourself)
in the browser, and an AI answers questions about you using only those facts.

- **Frontend**: plain HTML/CSS/JS (`public/`). The profile is stored in the
  browser's `localStorage` — it is never saved on the server. The robot avatar
  is pure CSS; its mouth animates while the browser's built-in text-to-speech
  (`speechSynthesis`) is speaking. The mic button uses the browser's built-in
  speech recognition (`SpeechRecognition` / `webkitSpeechRecognition`) — Chrome
  and Edge support this; Firefox and Safari currently don't, and the mic button
  disables itself automatically when it's unavailable.
- **Backend**: a small Express server (`server/`) with one endpoint,
  `POST /api/chat`. It exists only to keep the Groq API key out of the
  browser — it takes your profile text + question, asks the model on Groq,
  and returns the answer. It holds no database and no state between requests
  (except the RAG index below, which is kept in memory).
- **RAG (`server/rag.js`)**: a small retrieval-augmented-generation pipeline
  over a "Projects" knowledge base — see the walkthrough below.

## How the RAG pipeline works (`server/rag.js`)

This is a real, working RAG pipeline, just small enough to read start to finish
in one file:

1. **Load** — on first use, `rag.js` reads every `.txt`, `.md`, or `.docx` file
   in two folders: `server/data/projects/` (real project write-ups — shown as
   Project cards on the page *and* retrievable) and `server/data/knowledge/`
   (reference material that's retrievable only, not displayed — e.g. a system
   architecture doc). If `projects/` is empty, it falls back to a few
   resume-derived placeholder projects so there's something to test with.
2. **Split (chunking)** — each file's text is split on blank lines into
   paragraphs (long paragraphs get further split at sentence boundaries so no
   chunk is too big). Each resulting paragraph is one retrievable "chunk".
3. **Embed** — every chunk gets turned into a 384-number vector by a small
   local model (`Xenova/all-MiniLM-L6-v2`, via `@huggingface/transformers`). This
   runs fully offline on your machine after the first download — no API key,
   no per-request cost. Similar meaning → similar vector, roughly speaking.
4. **Retrieve** — when you ask the avatar a question, the question gets
   embedded the same way, then compared against every chunk's vector **from
   both folders** with **cosine similarity** (how closely two vectors point
   in the same direction). The closest matches above a relevance threshold
   are kept.
5. **Augment** — only those retrieved chunks (not the whole knowledge base)
   get appended to the system prompt sent to Groq for that one request.

Watch it happen: the server logs `[RAG] retrieved for "..." -> ...` (with
similarity scores) every time you ask a question, so you can see exactly which
chunk(s) got pulled in — or none, if the question wasn't related to any of them.

### Adding your own content

Two ways to feed it real material instead of the placeholders — pick the
folder based on whether it should show up as a Project card:

1. Drop a `.txt`, `.md`, or `.docx` file into `server/data/projects/` (shown
   on the page) or `server/data/knowledge/` (retrievable only).
2. Pull text off a webpage:
   ```bash
   cd server
   node scrape-url.js https://example.com/my-project-writeup my-project projects
   ```
   (a plain HTML-stripping script — works well on simple pages, not a real
   scraper for JS-heavy sites; omit the last argument to default to `knowledge/`)

Then restart the server to re-index. `GET /api/projects` serves only the
`projects/` chunks, and the "Projects" section on the page renders directly
from that endpoint — so the page and the AI's retrieval for "projects" always
match, while `knowledge/` content stays out of the visible page but is still
part of what the AI can answer from.

## Setup

```bash
cd server
npm install
export GROQ_API_KEY=gsk_...   # get one at console.groq.com/keys
npm start
```

Then open **http://localhost:3000** in your browser (Chrome or Edge recommended,
for the mic input).

> First `npm start` after adding RAG will download the embedding model
> (~30–90 MB, one time, needs internet) and cache it locally — the server logs
> `[RAG] index ready` once it's done. Every start after that is fast.

## Notes

- Change the port with `PORT=8080 npm start`.
- The AI is instructed to answer only from what you typed into the profile —
  it won't make things up about you.
- To reset your profile, use "Edit profile" in the app, or clear `localStorage`
  in the browser's dev tools.
- Model: defaults to `llama-3.3-70b-versatile` on Groq. Override with
  `GROQ_MODEL=<other-model-id> npm start` — see console.groq.com/docs/models
  for the current list.
