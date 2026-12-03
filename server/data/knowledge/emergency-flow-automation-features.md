# P1/P0 Incident Response Automation Bot — Features

## Project background

This project automates the P1/P0 incident response workflow for an operations
support (OSE) and SRE organisation, replacing a manual SOP with an automated
flow driven by a Lark (Feishu) bot. When a critical incident is declared in a
monitored group chat, the bot takes over the mechanical parts of the response:
opening a meeting, assembling an incident overview, paging the right on-call
people, and posting follow-up telemetry.

The goal was response time. Under the manual SOP, the first few minutes of a P0
were spent on coordination overhead — someone creating a meeting, someone else
retyping the issue into a summary format, someone else working out who to call.
The bot collapses all of that into a single declaration.

## What it automates

1. **Generate meeting link** — on a P1/P0 declaration, reserve a Lark video
   meeting, post the link into the declaring group, and start recording.
2. **Create incident overview** — build a structured, editable incident summary
   card and send it to the incident group.
3. **Deployment status within 48 hours** — notify the SRE team of recent
   deploys so they can assess whether a change contributed to the incident.
4. **Core metrics dashboard screenshots** — post periodic dashboard captures
   for the duration of the incident window.
5. **Paging on-call staff** — slash commands that resolve and invite the
   currently-on-duty developer, SRE, or product owner into the meeting.

## Incident declaration and detection

### P1 versus P0 handling

The two severities deliberately behave differently.

**P0** auto-creates a meeting when the declaration comes from the on-duty
operations account. If any other user declares or merely mentions "P0", the bot
does *not* create a meeting — it first DMs the on-duty account for confirmation,
which can also be ignored outright. This guard exists because a bare mention of
"P0" in conversation is common and should not spin up a meeting.

**P1** never auto-creates a meeting. Detection always routes to a confirmation
prompt asking whether a meeting is needed. If the responder declines, a button
remains available on the card so the meeting can still be created later without
re-declaring.

### Detection: regex plus LLM fallback

Declarations are detected in two stages:

1. **Regex** — a maintained list of declaration phrasings ("we will declare this
   as P0", "this is P0", "we tagged this issue as P0", and similar), plus guards
   for negation, an ignore-list, and suppression when a session is already
   active for that chat.
2. **LLM fallback** — messages that match no regex pattern are passed to Claude,
   which classifies the phrase as an actual declaration, a passing mention, or a
   question about whether something qualifies as a P0.

The LLM layer is not reliable on its own — classification was inconsistent
enough in practice that it could not be trusted as the sole trigger. The keyword
detection features below were added specifically to compensate: they catch
declarations the model would have missed, and they put a human confirmation step
in front of the cases where the model is most likely to be wrong.

### Duty reminders

When a meeting has been running for 5 and then 10 minutes, the bot notifies and
buzzes the on-duty personnel with guidance on what should have happened by that
point, scaled to whether the issue is classified as minor or major. This exists
because time-based checkpoints were the step most often skipped under the manual
process.

## Incident overview generation

Once the meeting link is posted, the bot DMs the on-duty account prompting it to
build an overview. The responder pastes text, uploads a screenshot, or forwards
the message describing the issue; the bot produces a formatted overview card
scoped to the group where the incident was declared.

Screenshot input is handled by OCR, and longer log dumps are summarised, both
via Claude — so the responder can forward a raw screenshot of an error rather
than transcribing it.

### Draft controls

- **Build overview** — generates a ready-to-send overview from the supplied
  text, screenshot, or forwarded message.
- **Clear draft** — discards previously submitted details and regenerates from
  new issue information, with a confirmation prompt before wiping the draft.
- **Participants** — lists which users have joined the meeting so far.
- **Help** — inline guidance for each button surfaced during overview creation.

### Overview preview

The generated overview is shown as a preview before it goes anywhere:

- **Send to group** — posts directly to the group where the incident was
  declared. Blocked until every required field is complete, so a half-filled
  overview cannot reach the incident group.
- **Generate** — has the model rephrase the issue text used to build the
  overview.
- **Edit** — modify the incident time via a calendar picker, plus the Issue,
  Impact Scope, and Support Request sections.
- **Cancel** — discards the preview and returns to a clean starting point.

### Editing and recalling after send

An overview that has already been posted to the group can still be corrected —
important because the first version is typically written under time pressure
with incomplete information. Recalling an overview reverts it to draft status
and returns it to the bot chat rather than deleting it.

### Manual overview

A fallback path for creating and sending an overview after a meeting has already
ended, for the case where the overview was missed during the incident itself.
Short typed commands select the destination group, with a cancel command to back
out if the wrong destination was chosen.

## Supporting automations

### Deployment status within 48 hours

Requires no operator action. The bot posts a summary of deploys from the last 48
hours into the incident group, which the SRE team uses to judge whether a recent
change is implicated in the incident.

### Core metrics screenshots

Also hands-off. After the deployment-status automation completes, the bot
captures the core metrics dashboard and posts it on a configured interval
(currently 20 minutes) for a 6-hour window. Operators can additionally request a
capture for a specific time range on demand.

## On-call routing

Rather than requiring anyone to know who is on duty, the bot resolves the
current on-call person from duty roster sheets at call time and invites them
directly.

Commands fall into a few families:

- **Team commands** — a short code per development or SRE team resolves that
  team's current duty holder.
- **Direct calls** — call explicitly tagged users.
- **Group escalation** — a single command pages the designated major-incident
  contact list; a second command escalates further when the on-duty SRE has not
  responded.
- **Per-title lookup** — for game-related incidents, commands of the form
  `/sre <title>` and `/po <title>` resolve the current SRE and product owner
  check-person for that specific title from the roster, so new titles need a
  roster entry rather than a code change.

Commands compose: several can be combined in one message behind a single leading
slash, and `/c @name` works inside a reply thread to pull in additional people.
When a contact joins the meeting the bot confirms their attendance
automatically, so no acknowledgement reply is needed.

The full command reference is also posted by the bot itself whenever an incident
is declared, appearing above the overview prompt so it is available at the
moment it is needed.

## Testing and monitoring

A dedicated test group allows the whole workflow to be exercised — declaring an
incident, generating a meeting link, screenshot and deployment automations —
without touching production incident channels. A separate DEV bot instance backs
it, and the bot DMs duty when testing occurs there so test traffic is never
mistaken for a live incident.

A monitoring group receives logs and errors from every session across the real
and test groups. After each meeting ends, the bot posts a wrap-up summarising
how it performed during that session, including any errors encountered.

## Engineering notes

- Session state is keyed by chat, with a compound key for concurrent meetings in
  the same chat. State is held in memory with optional disk persistence, which
  allows multiple replicas and survives a crash mid-incident.
- Three separate teardown paths converge on a single session-end routine: a
  typed end, a typed cancel, and the platform's native meeting-ended event. The
  cancel path pre-registers the meeting so the native event that follows does
  not double-post a terminal card.
- Claude is used for triage classification, screenshot OCR, and log
  summarisation, authenticated through a subscription login token rather than a
  pay-per-token API key.
