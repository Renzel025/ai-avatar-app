# Alert Incident Response (alert-ir-bot)

## Overview

alert-ir-bot is a Python/FastAPI service that turns an alert in the Lark alert group into one tracked incident, and makes sure a human either clears it or gets paged through PagerDuty. It never drops an alert: when anything is unclear or fails, it pages.

It does four jobs:

- Reads alerts. Threshold alert cards and failed test-automation runs posted in the alert group, plus run results pushed straight to the bot over HTTP.

- Decides who needs to know. A policy file says which alerts page at once and which wait for a check person, and for how long.

- Pages through PagerDuty. One bot incident is one PagerDuty incident.

- Keeps one Lark card per PagerDuty incident. The card changes colour as the incident moves (triggered, acknowledged, escalated, resolved) and carries the buttons people use to decide.

The code lives in alert-ir-bot/ inside the design vault. app/pipeline.py is the flow in code and the best place to start reading. State is a single SQLite file.

## How it works

Every alert ends in one of two places: a person clears it, or on-call is paged.

### From alert to a decision

- An alert arrives. The poller reads the alert group every 60 seconds, or the test automation pushes its run result to POST /alerts.

- Dedupe and parse. Each message id is handled once. Messages that are not alerts are ignored.

- Recovery? A recovery closes the open incident, and resolves PagerDuty if it was paged.

- Already open? A repeat of an open alert gets a "Still firing" reply in the same thread. No new incident, no second page.

- Open one incident and look up policy.yaml for the rule.

- Policy check. An always-page rule or severity pages at once. Failed test-automation runs are in this class.

- AI triage. If the AI says escalate, or fails in any way, the bot pages. AI triage is not wired yet, so today every alert that reaches this step pages.

- Wait for the check person. If the alert can wait and a check person is configured, the bot posts a yellow prompt card that @mentions them, and the clocks run.

- The answer decides. "Normal" from the check person resolves with no page. "Acknowledge" from anyone moves the incident to checking and keeps the firing clock running. When the active clock passes, the bot pages.

### From the page to a human decision

- The bot triggers PagerDuty through the Events API, with one dedup key per incident. If PagerDuty is unreachable it warns the group and retries every 60 seconds.

- PagerDuty opens the incident and alerts on-call.

- Zoho Flow forwards the PagerDuty event to POST /pagerduty/status.

- The bot posts the red card in the Lark group. An AI note follows 10 to 15 seconds later.

- A person watches the recording and presses one button. The next section covers the buttons.

- PagerDuty confirms, the card changes. Every later PagerDuty event comes back through Zoho Flow and edits the same card.

## PagerDuty cards and buttons

Each PagerDuty incident gets exactly one Lark card. The bot posts it red on triggered and edits the same message for every later state, so the group never sees a second card for the same incident.

- Card colour | State | Buttons

- Red | Triggered | Inform (check person) · Normal / Resolve · Send to SRE group

- Yellow | Acknowledged | Normal / Resolve · Send to SRE group · Create meeting

- Orange | Escalated | Normal / Resolve · Send to SRE group

- Green | Resolved | None

The red card ends with a fixed "How to decide" block. A person watches the recording, then picks one button:

- Button | Press it when | What the bot does

- Inform (check person) | The automation itself broke, for example an element was not found | Acknowledges in PagerDuty, then posts a yellow card in the alert group that @mentions the check person with the failed steps, the run summary, Watch recording and Open in PagerDuty

- Normal / Resolve | The run failed only because of a maintenance or an enhancement | Resolves the incident in PagerDuty; on a card linked to a bot alert it also records outcome human_normal

- Send to SRE group | The service is really broken, or there is a real problem in the game | Posts a red failure card to the SRE group and paints the clicked card orange. This is the escalation decision; PagerDuty is not touched

- Create meeting | People need to talk (yellow cards) | Creates one Lark video meeting per incident, owned by the clicker, and shows the link on the card in every later state

Three things hold for every click:

- The bot answers Lark at once with a toast, then does the PagerDuty call and the card edit in a background thread. Lark allows only 3 seconds for a callback.

- The card never shows a state PagerDuty has not confirmed. A click calls PagerDuty first and repaints only on success.

- The PagerDuty event that follows a click repaints the card the same way, so nothing doubles.

Each card state also gets a short AI note (app/ai_notes.py). The note is commentary only and never a paging decision. It is written in the background and added to the card when ready, about 10 to 15 seconds later. The resolved note is stored as outcome ai_summary and fed into later notes.

Changes made in the PagerDuty app are painted too: an escalation there turns the card orange, and a snooze is shown on the card. app/cards.py is the only file that knows what a card looks like.

## Architecture

One FastAPI process with four HTTP routes, two background threads and one SQLite file.

### HTTP routes (app/main.py)

- Route | Called by | Auth | What it does

- POST /lark/events | Lark | Verification token; decrypts when LARK_ENCRYPT_KEY is set | Human replies in incident threads (im.message.receive_v1) and card button clicks (card.action.trigger). Messages are handled in a background task so Lark gets a fast 200. A click is refused if the token is empty

- POST /pagerduty/status | Zoho Flow | Header X-Status-Secret | Receives every PagerDuty event and paints the incident's card. An incident id the bot has never seen is confirmed with PagerDuty REST before any card is posted

- POST /alerts | Test automation | Header X-Alert-Secret; returns 503 when no secret is configured | Receives a run result as JSON and opens or recovers the incident directly, without reading the Lark card

- GET /health | External monitor | None | Returns 503 when the sweeper or poller goes stale, so something outside can notice the bot dying

### Modules (app/)

- File | Role

- pipeline.py | The whole flow: alert path, check-person replies, paging, PagerDuty card painting, button actions

- alert_parser.py | Turns Lark cards and text into an Alert. Returns nothing for the bot's own cards, so they are never treated as alerts

- policy.py | Reads policy.yaml; re-read when the file changes, no restart needed

- cards.py | Every Lark card layout: PagerDuty card, prompt card, inform card, SRE card, the bot's own incident card

- lark_client.py | Lark API: token, post and edit cards, replies, meetings, list messages, event decryption

- pagerduty.py | PagerDuty Events API v2 (trigger, acknowledge, resolve) and REST calls for button clicks

- ai_notes.py | Short AI note per card state. Runs the Claude Code CLI headless by default; there is no Anthropic API key

- ai_triage.py | AI triage decision. Intentionally unfinished: it raises NotImplementedError, which the pipeline treats as "page"

- workers.py | The two background threads

- db.py | SQLite access, one shared connection behind a lock

- config.py | All settings from .env

### Background threads (app/workers.py)

- Sweeper, every SWEEP_INTERVAL_SEC (30 s): pages incidents whose clock has passed, retries failed PagerDuty triggers 60 s later, and announces the end of a snooze window once.

- Poller, every LARK_POLL_INTERVAL_SEC (60 s in production): reads the last 20 messages of the alert group. On its first pass it only marks them as seen, so old alerts are never handled again after a restart.

The poller is the main alert path, not a fallback. The alert cards are posted through the same Lark app the bot logs in as, and Lark does not deliver events for an app's own messages.

### Incident states

An incident moves new → waiting → checking → paged or resolved. waiting means the check person has been asked; checking means someone acknowledged and the firing clock is still running.

### Database tables

- Table | Holds

- incidents | One row per incident: fingerprint, status, deadline, thread ids, check person, PagerDuty dedup key, policy and alert snapshots

- decisions | Audit trail of every decision, by stage: policy, ai, reply, pagerduty

- outcomes | How each incident ended (human_normal, timeout_paged, ai_summary, ...). Later AI notes and triage learn from this

- processed_messages | Message ids already handled, so nothing is processed twice

- pd_cards | One row per PagerDuty incident: the Lark message to edit, state, history lines, AI notes, meeting link

The fingerprint is the normalised rule name and is the dedupe key for open incidents. The PagerDuty dedup key is the fingerprint plus the unix time, so one bot incident is one PagerDuty incident.

## Rules that never change

These come from the design vault's Process Flow note and are enforced in app/pipeline.py.

- Never drop an alert. Any failure pages: AI exception, bad JSON, unknown decision, no check person, Lark error.

- Only the tagged check person can say "normal". Anyone can acknowledge. Negations such as "not normal" or "not ok" are matched first and count as unclear, never as normal. There is no "escalate" word.

- Silence is not normal. Two clocks run from the alert's start: wait_minutes (nobody acknowledged; 0 means no such deadline) and firing_minutes (still open, acknowledged or not). Acknowledging swaps the first clock for the second and never stops it.

- Verdicts go to the group, not the thread. The yellow prompt and the resolved message are top-level messages in the group chat. Replies to the prompt message count as answers.

- One fixed Lark group, one thread per incident. A repeat of the same alert updates the same thread instead of opening a new incident.

- PagerDuty status reaches Lark through Zoho Flow. The card never shows a state PagerDuty has not confirmed. Zoho Flow is required.

- Paging is idempotent. page() does nothing if the incident is already paged or resolved.

- A snooze quiets both sides. A snooze in PagerDuty also mutes "Still firing" replies for that alert until the window ends. The bot announces the end of the window once.

- No unauthenticated routes. The three write routes each check a secret or token.

## Run it locally

Local runs need no Lark or PagerDuty credentials. DRY_RUN=1 is the default and makes the bot log every outside call instead of making it. Run everything from alert-ir-bot/.

python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env     # then set ALERT_CHAT_ID=oc_test and ALERT_BOT_SENDER_ID=cli_alertbot
# in policy.yaml set defaults.check_person: ou_checkperson
uvicorn app.main:app --port 8080 --reload

In a second terminal, walk one alert through the flow:

./scripts/simulate.sh alert              # fake alert: incident opened, then paged (AI triage is not wired)
./scripts/simulate.sh alert              # same alert again: "Still firing", no second page
export ALERT_MSG_ID=<id printed by the alert step>
./scripts/simulate.sh reply normal       # check person replies: resolved (only once triage returns can_wait)
./scripts/simulate.sh reply acknowledge  # status checking, plus the bot's own incident card
./scripts/simulate.sh pd acknowledged    # what Zoho Flow would send to /pagerduty/status
curl -s localhost:8080/health
sqlite3 alert_ir.sqlite3 'select id,status,rule_name from incidents; select * from decisions;'

The log and the two SQLite tables show what the bot decided and why.

## Configuration

All settings come from .env (template: .env.example), and the paging policy comes from policy.yaml. Never commit .env.

### Main .env settings

- Setting | Default | Meaning

- DRY_RUN | 1 in the template | 1 logs instead of calling Lark and PagerDuty. Set 0 in production

- LARK_APP_ID, LARK_APP_SECRET | empty | The Lark app the bot logs in as

- LARK_VERIFICATION_TOKEN | empty | Checks that events and card clicks come from Lark. Clicks are refused without it

- ALERT_CHAT_ID | empty | The alert group

- ALERT_BOT_SENDER_ID | empty | Sender of the alert cards. In production this equals LARK_APP_ID

- FIXED_GROUP_CHAT_ID | empty | Empty means the bot answers in the alert group

- SRE_CHAT_ID | empty | Where Send to SRE group posts. The bot must be a member

- LARK_POLL_INTERVAL_SEC | 0 | Set 60 in production; polling is the only way alert cards are seen

- ALERT_SOURCES | threshold,test-automation | Which alert kinds open incidents

- ALERT_PUSH_SECRET | empty | Secret for POST /alerts. Empty disables the route

- PAGERDUTY_ENABLED | 1 | 0 runs without PagerDuty: a group alarm that @mentions the check person replaces the page

- PD_ON_ACKNOWLEDGE | 0 | 1 opens the PagerDuty incident, already acknowledged, as soon as someone acknowledges in Lark

- PD_ROUTING_KEY | empty | PagerDuty Events API v2 integration key, used to trigger

- PD_API_KEY, PD_FROM_EMAIL | empty | PagerDuty REST token and login email, used by the card buttons

- PD_STATUS_SECRET | change-me | Zoho Flow must send this in X-Status-Secret

- AI_BACKEND | claude_code | claude_code, anthropic or off

- AI_NOTES | 1 | AI note on each card state

- CLAUDE_CODE_OAUTH_TOKEN | empty | Server login for the Claude Code CLI, from claude setup-token

- DEFAULT_WAIT_MINUTES | 0 | Fallback for wait_minutes; 0 means no acknowledge deadline

- DEFAULT_FIRING_MINUTES | 20 | Fallback for firing_minutes

- SWEEP_INTERVAL_SEC | 30 | How often the clocks are checked

- DATABASE_PATH, POLICY_PATH | alert_ir.sqlite3, policy.yaml | In Docker both live under /data

Do not put a comment on the same line as an empty value and expect it to be read as text; config.py strips inline # comments.

### policy.yaml

The file is re-read when it changes, so edits apply without a restart. Lookup order:

- defaults: always_page, check_person (Lark open_id), check_person_name, wait_minutes, firing_minutes.

- The first entry in rules whose match regex fits the rule name. Matching is case-insensitive.

- severity_overrides: per-severity deadlines. P1, high and error set wait_minutes: 5.

- severity_always_page: P0 and critical always page. No rule can override this floor.

Current rules: ^test-automation: always pages, payment|deposit|withdraw|login always pages, and provider.*drop waits with a 30 minute firing clock.

## Deployment

Production runs as one Docker container on the ECS server. Lark and Zoho Flow both need a public HTTPS URL to reach it.

### Server

cp .env.example .env && nano .env                  # DRY_RUN=0, real keys
mkdir -p data && cp policy.yaml data/policy.yaml   # live policy file, edit without rebuilding
docker compose up -d --build
docker compose logs -f bot
curl -s https://<domain>/health

- The container listens on 127.0.0.1:8080 only. The host's nginx owns port 443 and proxies to it (deploy/nginx-alert-bot.conf). Caddy is an optional compose profile for servers with no web server on 443.

- State lives in ./data/ (SQLite file and policy.yaml) and survives rebuilds. Back it up.

- Card times use TZ, default Asia/Manila.

- Point an external monitor at /health. The bot cannot page about its own death.

### Lark app

- Permissions: im:message, im:message:send_as_bot, im:message.group_msg, im:chat:readonly, and vc:reserve for Create meeting.

- Event subscription: request URL https://<domain>/lark/events, event im.message.receive_v1. The card callback (card.action.trigger) uses the same URL.

- Add the bot to the alert group and to the SRE group.

### PagerDuty setup

The bot triggers incidents on the service alert-ir-bot-test through its Events API v2 integration; that integration key is PD_ROUTING_KEY. Incidents appear as "Triggered through the API" and, when a person clicks Normal / Resolve in Lark, "Resolved through the API".

The service uses the escalation policy alert-ir-test.

The webhook subscription that feeds Zoho Flow must include incident.unacknowledged, so the card goes red again after a snooze ends.

### Zoho Flow setup

One flow, "PD incident → Lark", receives every PagerDuty webhook and forwards it to the bot with a Send Webhook step:

POST https://<domain>/pagerduty/status
Header: X-Status-Secret: <PD_STATUS_SECRET>

The forwarded fields are event, incident_id, title, url, urgency, service, agent and incident_key. The bot builds and paints the card itself, so the flow only has to forward. Zoho Flow has no management API; changes are made by hand in its builder.

### AI notes backend

There is no Anthropic API key. The default backend, AI_BACKEND=claude_code, runs the Claude Code CLI headless inside the container. On the server, run claude setup-token on a logged-in machine and put the token in CLAUDE_CODE_OAUTH_TOKEN. AI_BACKEND=anthropic switches to the SDK if a key ever exists, and off disables AI calls.

## Tests

Three test modules run with plain Python from alert-ir-bot/; pytest is not needed. Together with simulate.sh and the SQLite tables they are the whole test harness. There is no linter config or lockfile.

- Command | Covers

- python -m tests.test_alert_parser | Real cards copied from the group. When a new card format appears, add it here first

- python -m tests.test_pd_cards | One incident walked through trigger, escalate, acknowledge, snooze and resolve with fake PagerDuty and Lark. The order of the tests matters

- python -m tests.test_check_person | The yellow prompt, the acknowledge card, both clocks and the buttons

## Known limits and open items

- AI triage is not wired. app/ai_triage.py raises NotImplementedError on purpose, so the wait-for-check-person path is only reached once it returns can_wait. Until then every new alert pages.

- The escalation policy has two levels. alert-ir-test escalates to Level 2 after 5 minutes. PagerDuty's own escalation paints the card orange, the same colour as Send to SRE group. The design calls for one level so that orange only ever means a person sent it to SRE.

- Late edits to a run card are missed. The test-automation card is edited in place, so a failure that appears only in the final edit is not seen by the poller. The POST /alerts push avoids this.

- A real MonitorFlow alert has not been seen yet. Its card format is unknown; the text template in the parser is unverified and kept for simulate.sh.

- The CRITICAL threshold card from another automation is parsed as an alert, so it pages. Whether the bot should act on it is undecided. ALERT_SOURCES controls which kinds open incidents.

- The README is behind the code. It still describes an "escalate" reply word and an older Zoho Flow body. This document and CLAUDE.md are current.

- The code is simpler than the target stack. The vault's Tech Stack note describes Postgres, httpx and APScheduler; the code deliberately uses SQLite, requests and daemon threads.

- Open question: the Zoho flow still has a Decision step after Send Webhook. Do its branches still do anything, now that the bot builds the cards itself?
