# Drop your content here

There are two subfolders, for two different purposes:

- **`projects/`** — real project write-ups. These are shown as "Projects"
  cards on the page *and* retrievable by the AI. If this folder is empty,
  `rag.js` falls back to a few resume-derived placeholder projects just so
  there's something to test against.
- **`knowledge/`** — reference material (docs, architecture write-ups,
  anything you want the AI to be able to answer questions about) that's
  retrievable by the AI but does **not** show up as a Project card. Use this
  for things that aren't really "a project" — like a system architecture doc.

Any `.txt`, `.md`, or `.docx` file placed in either folder gets picked up
automatically the next time the server starts — split into paragraph-sized
chunks and embedded for retrieval.

Two ways to get content in:

1. **Write it yourself** — drop a `.txt`, `.md`, or `.docx` file into
   `projects/` or `knowledge/` (one file per topic, or one file with several
   paragraphs — each paragraph becomes its own chunk).
2. **Pull it from a webpage** — from the `server/` folder:
   ```bash
   node scrape-url.js <url> <output-name> [projects|knowledge]
   ```
   Defaults to `knowledge/` if you don't specify a folder. Example:
   ```bash
   node scrape-url.js https://example.com/my-project-writeup my-project projects
   ```

Then restart the server (`npm start`) to re-index.
