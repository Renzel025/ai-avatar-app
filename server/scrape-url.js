// Pulls the text off a webpage and saves it into server/data/<folder>/, where
// rag.js will automatically pick it up and index it the next time the server
// starts.
//
// Usage:
//   node scrape-url.js <url> <output-name> [projects|knowledge]
//   node scrape-url.js https://example.com/my-project write-up projects
//   -> saves to server/data/projects/write-up.txt (shown as a Project card + retrievable)
//   node scrape-url.js https://example.com/docs architecture
//   -> folder defaults to "knowledge" (retrievable only, not shown as a card)
//
// This is a plain regex-based HTML strip, not a real HTML parser — it works
// well on simple, text-heavy pages, but won't cleanly separate real content
// from navigation/ads/footers on a complex site. Good enough for pulling your
// own blog post or a project write-up; don't expect it to scrape anything.

const fs = require("fs");
const path = require("path");

function htmlToText(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<\/(p|div|li|h[1-6]|br|section|article)>/gi, "\n\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

async function main() {
  const [, , url, outputName, folderArg] = process.argv;
  if (!url || !outputName) {
    console.error("Usage: node scrape-url.js <url> <output-name> [projects|knowledge]");
    console.error("Example: node scrape-url.js https://larkopsai-architecture.netlify.app/ architecture knowledge");
    process.exit(1);
  }
  const folder = folderArg === "projects" ? "projects" : "knowledge";

  const res = await fetch(url);
  if (!res.ok) {
    console.error(`Failed to fetch ${url}: ${res.status} ${res.statusText}`);
    process.exit(1);
  }
  const html = await res.text();
  const text = htmlToText(html);

  const targetDir = path.join(__dirname, "data", folder);
  fs.mkdirSync(targetDir, { recursive: true });
  const outPath = path.join(targetDir, `${outputName}.txt`);
  fs.writeFileSync(outPath, text, "utf8");

  console.log(`Saved ${text.length} characters of extracted text to ${outPath}`);
  console.log(
    folder === "projects"
      ? "This will show up as a Project card on the page and be retrievable by the AI."
      : "This is retrievable by the AI but will NOT show up as a Project card."
  );
  console.log("Restart the server (npm start) to re-index and pick up the new content.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
