# How this portfolio was built

A start-to-finish account of how the AI Avatar portfolio came together, in the
order the work happened. For how the finished system works, see
[DOCUMENTATION.md](DOCUMENTATION.md).

The dates come from the project's file history and the notes left in the code,
so they show when each part landed, not every step in between.

## The idea

A normal portfolio is a page you read. This one is a page you can ask. A robot
avatar answers questions about my work out loud, and it is only allowed to use
what I have actually written about myself and my projects.

Three rules shaped every later decision:

- **No made-up answers.** If the material does not cover a question, the avatar
  says it does not know.
- **Small enough to read.** No framework, no database, no build step.
- **One codebase.** The same server runs on my laptop and in production.

## Stage 1 — A chat that only knows the profile (9 Aug 2026)

The first version was a plain HTML page and a small Express server with one
endpoint, `POST /api/chat`.

- The visitor's profile (name and facts) was saved in the browser's
  `localStorage` and sent with every question, so the server stored nothing.
- The server existed for one reason: to keep the model's API key out of the
  browser. It forwarded the profile and question to Groq
  (`llama-3.3-70b-versatile`) and returned the reply.
- The browser spoke the reply with `speechSynthesis`, and the mic button used
  the browser's speech recognition.

## Stage 2 — Adding retrieval (9 Aug)

A profile box cannot hold whole project write-ups, so the same day a small RAG
pipeline went into `server/rag.js`:

1. Read the files in `server/data/`.
2. Split them into chunks.
3. Embed each chunk locally with `all-MiniLM-L6-v2`.
4. Embed each question the same way and keep the closest chunks.
5. Add those chunks to the prompt.

There is no vector database. About 150 chunks fit in a plain array, and
comparing a question against all of them takes almost no time.

Two helper scripts came with it: `scrape-url.js` to pull text from a webpage,
and `rag-check.js` to test retrieval from the command line without a model key.

## Stage 3 — Putting it on Vercel (9–10 Aug)

- `api/index.js` was added as a four-line file that re-exports the Express app,
  so Vercel runs exactly the code that runs locally.
- `vercel.json` routes `/api/*` to that function and bundles `server/data/`
  into it.
- The embedding model's cache was moved to `/tmp`, the only writable folder in
  a serverless function.
- The model was switched to its 8-bit version (about 23 MB instead of 90 MB) to
  shorten cold starts, since every new container downloads it again.

The first project material and demo videos went in at this point, and
`.vercelignore` was written to keep source exports and internal reference
material out of the deployed site.

## Stage 4 — Real projects and cards (29–31 Aug)

- `server/data/` was split into two folders: `projects/` (shown as cards and
  searchable) and `knowledge/` (searchable only, for the detail).
- The Projects section started rendering from `GET /api/projects`, so the page
  and the avatar always describe the same set of projects.
- Four more projects were written up, each with a short card text, a longer
  knowledge file, a process-flow diagram and a demo video.
- Lookup tables in `app.js` added buttons, tech chips, images and demo clips to
  each card by matching the project id.
- A resume download button was added. The model is told to point to it and not
  read the resume aloud.

## Stage 5 — Fixing bad answers (August to September)

Most of the learning happened here. Each fix came from a real wrong answer.

| Problem | Cause | Fix |
|---|---|---|
| "I don't have that information" on follow-up questions | "How was it deployed?" has no topic, so it matched nothing | Build the search query from the last two user messages plus the new one |
| The avatar listed only two projects | Retrieval returns the best few chunks, never the whole list | Send the full list of project titles in every prompt |
| "That is not in the profile" when the answer was in a project file | The model treated profile and project material as separate sources | State in the prompt that both describe the same person |
| One project shown as several cards | The chunk loader was used for display | A second loader that returns one item per file |
| Hundreds of one-line chunks | Text exported from HTML has many short lines | Merge small neighbouring paragraphs back up to 800 characters |
| The right chunk ranked 5th to 7th and was dropped | Short questions score chunks almost equally | Send the top 8 chunks, not 2 or 3 |
| Asterisks read aloud | The model replied in markdown | Ask for plain sentences and strip formatting before speaking |

Every chat turn now logs the question, the query actually searched and each
chunk's score, so a weak answer can be traced without redeploying.

## Stage 6 — Claude, a fallback and a proper voice (29 Aug to 27 Sep)

- **Claude became the main model**, with Groq kept as the fallback. If Claude
  errors, refuses or returns nothing, Groq answers. If the Claude key is
  missing or rejected, the server stops trying it for that process.
- **Missing keys no longer crash the site.** Each provider is set up inside a
  guard, so a missing key disables one provider and nothing else.
- **ElevenLabs voice was added as an option.** Browser voices differ on every
  device, so a hosted voice gives every visitor the same one. It has an 8
  second timeout and never delays the text answer.

## Stage 7 — The redesign (17–27 Sep)

- A sixth project, the AI video reel generator, was added.
- The page was rebuilt as a full portfolio: hero, expertise, work history and
  projects, with the chat as a panel that opens when the robot is clicked.
- The robot avatar was rewritten (`robot.js`) and an animated wave background
  was added (`waves.js`).

## Stage 8 — Documenting and publishing (3 Dec 2026)

- Wrote the documentation and a flowchart of the three main flows.
- Added the site itself as a seventh project card, with buttons to both.
- Fixed a failed deployment: a dependency of the embedding library tried to
  download optional GPU files that no longer exist. Setting
  `ONNXRUNTIME_NODE_INSTALL_CUDA=skip` in the Vercel project skips them.
- Put the project under git and pushed it to GitHub.

## What I would tell someone starting the same project

1. **Start without retrieval.** Get one question answered end to end first.
2. **Log the scores.** Almost every bad answer was a retrieval problem, and the
   logs showed it immediately.
3. **Test follow-up questions early.** Single questions work long before a
   conversation does.
4. **Do not rely on retrieval for lists.** Anything that must be complete goes
   into the prompt directly.
5. **Treat the knowledge base as public.** The avatar can quote any file in it,
   so scrub names, internal links and credentials before a file goes in.
6. **Set up `.gitignore` before the first commit**, and list the same private
   folders that the deploy ignore file lists.
