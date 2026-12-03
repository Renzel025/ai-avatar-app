# Provider Test Automation

When a game provider's traffic drops or spikes, an alert card lands in a Lark / Feishu
group. This automation reads that card and checks the provider the way a player would:
it logs in, opens one game of that provider, confirms the game loaded, places the minimum
bet, and confirms the bet in the site's own bet record. A report card with a screen
recording goes back to the same group. Each alert is tested twice, on desktop Chrome and
on a real Android phone.

The games draw on a canvas with no page elements to click, so Midscene.js and a Gemini
vision model find the buttons from screenshots. SeleniumBase gets past the bot check and
Playwright drives the rest. Claude writes only the one-sentence summary; the pass and fail
ticks come from recorded facts.

This is the current version of the alert-triggered testing project. The alert now arrives
as a chat message the Mac reads itself, so no webhook, tunnel or inbound access is needed.
