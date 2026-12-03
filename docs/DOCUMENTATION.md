# AI Avatar — Documentation

A personal profile website with a talking robot avatar. Visitors ask questions
by typing or speaking, and the avatar answers out loud using only the facts in
the profile and a small knowledge base of project write-ups.

For a visual version of the flows described here, open
[public/ai-avatar-flowchart.html](../public/ai-avatar-flowchart.html) in a
browser, or use the "How it works" button on the site's own project card.

## Contents

1. [What it does](#what-it-does)
2. [How it is built](#how-it-is-built)
3. [Project layout](#project-layout)
4. [Running it locally](#running-it-locally)
5. [Environment variables](#environment-variables)
6. [API](#api)
7. [What happens on a chat turn](#what-happens-on-a-chat-turn)
8. [The RAG pipeline](#the-rag-pipeline)
9. [The frontend](#the-frontend)
10. [Adding content](#adding-content)
11. [Deploying](#deploying)
12. [Debugging answers](#debugging-answers)
13. [Limits](#limits)

## What it does

- Shows a profile page: hero, expertise, work history and project cards.
- Opens a chat panel when the robot avatar is clicked.
- Answers questions about the person, grounded in the profile text and the
  project write-ups. If neither covers the question, it says so instead of
  guessing.
- Speaks every answer, and accepts spoken questions in browsers that support
  speech recognition (Chrome and Edge).

## How it is built

| Part | Technology |
|---|---|
| Frontend | Plain HTML, CSS and JavaScript. No framework, no build step. |
| Backend | One Express app (`server/server.js`). |
| Answering model | Claude first, Groq (`llama-3.3-70b-versatile`) as the fallback. |
| Retrieval | Local embeddings (`Xenova/all-MiniLM-L6-v2`, 384 dimensions) held in memory. No vector database. |
| Voice out | ElevenLabs if configured, otherwise the browser's `speechSynthesis`. |
| Voice in | The browser's `SpeechRecognition`. |
| Hosting | Vercel. `api/index.js` re-exports the same Express app. |

The server stores nothing between requests. The profile lives in the visitor's
`localStorage` and is sent with each question. The only state the server keeps
is the embedding index, which is built once per process and held in memory.

## Project layout

```
ai-avatar-app/
├── api/index.js          Vercel entry point; re-exports server/server.js
├── public/               The website (served as static files)
│   ├── index.html        Page structure and the chat panel
│   ├── app.js            Chat, voice, profile storage, project cards
│   ├── robot.js          The avatar
│   ├── waves.js          Hero background animation
│   ├── style.css
│   └── media/            Project videos and flow diagrams
├── server/
│   ├── server.js         Express app: /api/chat and /api/projects
│   ├── rag.js            Load, split, embed, retrieve
│   ├── rag-check.js      Test retrieval from the command line
│   ├── scrape-url.js     Pull text from a webpage into the knowledge base
│   └── data/
│       ├── projects/     One file per project; shown as cards and retrievable
│       └── knowledge/    Retrievable only; never displayed
├── docs/                 This documentation
└── vercel.json           Routes /api/* to the function and bundles server/data
```

## Running it locally

```bash
cd server
npm install
npm start            # http://localhost:3000
```

The same process serves the API and the website. Set at least one model key
first (see below).

The first start downloads the embedding model (about 23 MB) and embeds every
chunk. The server logs `[RAG] index ready` when it can answer. Later starts
reuse the cached model.

There is no build, lint or test script. To check retrieval without a model key:

```bash
node server/rag-check.js "how was it deployed?"
node server/rag-check.js          # runs a default set of questions
```

## Environment variables

Put these in a `.env` file or export them in the shell. Never commit `.env`.

| Variable | Needed | Purpose |
|---|---|---|
| `ANTHROPIC_API_KEY` | One model key is required | Claude, with a Console API key. |
| `ANTHROPIC_AUTH_TOKEN` | Alternative to the key above | Claude, with an OAuth token. Ignored if the API key is also set. |
| `ANTHROPIC_MODEL` | Optional | Claude model id. Default `claude-opus-5`. |
| `GROQ_API_KEY` | One model key is required | Groq, used when Claude is unavailable or fails. |
| `GROQ_MODEL` | Optional | Groq model id. Default `llama-3.3-70b-versatile`. |
| `ELEVENLABS_API_KEY` | Optional | Hosted voice. Both ElevenLabs values must be set to enable it. |
| `ELEVENLABS_VOICE_ID` | Optional | The voice to use. |
| `ELEVENLABS_MODEL` | Optional | Default `eleven_turbo_v2_5`. |
| `PORT` | Optional | Local port. Default `3000`. |

A missing key only disables that one provider. The site still loads, and the
chat works as long as one model provider is configured.

## API

### `POST /api/chat`

Request:

```json
{
  "profile": "Name and facts about the person",
  "message": "What projects has he built?",
  "history": [
    { "role": "user", "content": "..." },
    { "role": "assistant", "content": "..." }
  ]
}
```

Response:

```json
{ "reply": "Plain-text answer.", "audio": "data:audio/mpeg;base64,..." }
```

`audio` is present only when ElevenLabs is configured and responded in time.

| Status | Meaning |
|---|---|
| 200 | Answered. |
| 400 | `message` is missing, empty or longer than 2000 characters. |
| 502 | No model provider could produce an answer. |

### `GET /api/projects`

Returns one entry per file in `server/data/projects/`:

```json
{ "projects": [ { "id": "project-<filename>", "title": "...", "text": "..." } ] }
```

The title comes from the file's first `# heading`, or from the filename if
there is none.

## What happens on a chat turn

1. **The browser sends** the profile, the new message and the recent history.
2. **The server validates** the message and trims the history to the last 8
   turns.
3. **A retrieval query is built** from the last two user messages plus the new
   one. A follow-up such as "how was it deployed?" has no topic of its own, so
   embedding it alone would match nothing.
4. **Retrieval runs.** The query is embedded and compared against every chunk.
   Chunks scoring below 0.25 are dropped; up to 8 of the rest are kept.
5. **The system prompt is assembled** from four parts:
   - the answering rules (use only the given material, 1 to 3 plain sentences,
     no markdown, because the reply is read aloud);
   - the profile text;
   - the full list of project titles, so "what are his projects?" always gets
     the complete list and not just the ones retrieval happened to return;
   - the retrieved chunks, which supply the detail.
6. **A model answers.** Claude is tried first. If it errors, refuses or returns
   nothing, Groq answers instead. After an authentication failure Claude is
   skipped for the rest of that process.
7. **The reply is voiced.** If ElevenLabs is configured, the server requests
   audio with an 8 second timeout. A slow or failed voice call never blocks the
   text answer.
8. **The browser shows the text** and plays the audio, or speaks the text with
   `speechSynthesis` if no audio came back.

## The RAG pipeline

Everything is in `server/rag.js`.

| Step | What happens |
|---|---|
| Load | Reads every `.txt`, `.md` and `.docx` file in `data/projects/` and `data/knowledge/`. |
| Split | Splits on blank lines. Paragraphs over 800 characters are split at sentence ends. |
| Merge | Adjacent small paragraphs are joined back up to 800 characters, so short lines do not become hundreds of tiny chunks. |
| Embed | Each chunk becomes a 384-number vector, computed locally. |
| Retrieve | The question is embedded the same way and compared with every chunk by cosine similarity. |
| Augment | The best matches are added to the prompt for that one request. |

Tuning constants at the top of the file:

| Constant | Value | Effect |
|---|---|---|
| `RELEVANCE_THRESHOLD` | 0.25 | Chunks below this score are dropped. |
| `DEFAULT_TOP_K` | 8 | Maximum chunks sent to the model. |
| `MAX_CHUNK_LENGTH` | 800 | Maximum characters per chunk. |

Two things to know:

- **The index is built once per process.** Changes in `server/data/` take
  effect only after a restart.
- **`data/projects/` is loaded two ways.** `loadWholeFilesFromDir` returns one
  item per file for the project cards. `loadChunksFromDir` returns many chunks
  per file for retrieval. Using the chunk loader for display shows one project
  as several duplicate cards.

If `data/projects/` is empty, a few built-in example projects are used so the
pipeline still has something to retrieve.

## The frontend

- **Profile.** Name and facts are saved in `localStorage`. Each visitor's edits
  stay in their own browser.
- **Chat.** `app.js` posts to `/api/chat` and appends the reply to the log.
  Markdown characters are stripped before display and speech.
- **Voice.** Server audio is played when present. Otherwise the browser speaks
  the text. The mic button disables itself where speech recognition is not
  available.
- **Project cards.** Rendered from `/api/projects`. Two lookup tables in
  `app.js` decorate a card by matching part of the project id:
  `PROJECT_LINKS` adds buttons and `PROJECT_STACK` adds technology chips. The
  card body comes from the markdown file.
- **Resume.** When a question mentions the resume or CV, a download button
  appears beside the answer and the model is told not to recite the document.

## Adding content

Choose the folder by whether the content should appear as a card:

- `server/data/projects/` — shown as a card and retrievable. One file per
  project, about 130 words.
- `server/data/knowledge/` — retrievable only. Put the detail here.

To import a webpage:

```bash
cd server
node scrape-url.js <url> <output-name> [projects|knowledge]
```

Then restart the server.

Everything in `server/data/` ships with the deployed function, and the chat can
quote any of it. Treat the folder as public: remove names, internal links and
credentials before adding a file.

## Deploying

```bash
vercel --prod
vercel logs --follow
```

`vercel.json` sends `/api/*` to `api/index.js` and bundles `server/data/**`
into the function. Set the environment variables in the Vercel project
settings.

The first request after a cold start takes about 14 seconds, because the
container downloads the embedding model and embeds every chunk before it can
answer. Warm requests take under a second.

## Debugging answers

The server logs each chat turn:

```
[RAG] asked    : "how was it deployed?"
[RAG] embedded : "tell me about the encoder monitor how was it deployed?"
[RAG] matched  : 8 chunk(s), scores 0.612 → 0.431
[RAG]   1. 0.612  automation-monitoring-encoders (part 3)
[RAG] roster   : 6 project(s)
[LLM] answered by claude-opus-5
```

| Score | Reading |
|---|---|
| 0.6 and above | A solid match. |
| 0.3 to 0.4 | Weak. Expect a hedged answer. |
| `matched: NOTHING` | No chunk passed the threshold, so the model had only the profile and the project list. |

If the first and last scores are nearly equal, the ranking did not tell the
chunks apart, and the right one may have been left out.

## Limits

| Limit | Value |
|---|---|
| Message length | 2000 characters |
| Profile length | 8000 characters |
| History | Last 8 turns |
| Reply length | 450 tokens |
| Request body | 200 KB |
| Voice timeout | 8 seconds |
