# Lark–Jenkins Deployment Automation (ChatOps CI/CD)

A Jenkins CI/CD control plane for the incident-response bot, driven from a Lark
group chat. It ships a tested commit from the dev bot to the prod bot with a human
approval gate in between, and the whole flow — trigger, status, approval — happens
in chat rather than in the Jenkins UI.

## The pipeline

A declarative Jenkinsfile with eight stages: checkout the dev commit and record its
SHA, build a Python virtualenv, run tests, optionally run live dry-run smoke tests,
merge the tested commit into the prod repository, deploy the dev server, pause for
approval, then deploy the prod server.

The test stage is a hard gate — `compileall` on the shipped modules plus `ruff` with
only the real-bug rules selected (undefined names, broken f-strings), not style
checks. Either failure stops the pipeline and nothing is promoted.

Promotion is a **merge, not a force-push**. At setup the two repositories had
genuinely diverged — dev was well ahead, but prod carried its own commits that dev
did not have. Force-pushing would have destroyed real prod-only work, so promotion
was implemented as a merge permanently, with a parameter to choose between failing
loudly on conflict and auto-resolving to the dev side.

The approval stage is an `input` step with a 24-hour timeout, and the pipeline-level
timeout is set above that so the wait itself cannot fail the build. Concurrent builds
are disabled.

## The ChatOps bridge

A standalone FastAPI service with its own dedicated Lark app and its own systemd
unit — deliberately not part of either bot's codebase, so Jenkins logic stays out of
the bot and can be restarted independently.

It connects **outbound** to Lark over a WebSocket long-connection, so there is no
public webhook and no open inbound port. A direct webhook path (with AES decryption
and the URL-verification handshake) is kept working as an alternative.

Every inbound message passes two filters before it can do anything: anything older
than a staleness window is dropped, and message IDs are deduplicated. Lark redelivers
messages on reconnect, and a redelivered message must never double-fire a build or a
production approval.

### Why not MCP

Three designs were considered for "Lark chat → Jenkins". MCP was rejected on shape:
an MCP server never initiates, it only waits to be called, so it cannot listen to a
group chat and push messages on its own. A webhook plus a small standalone service was
the right fit for "chat command → deterministic trigger".

An earlier iteration had the dev bot forward matching commands to the bridge over a
local port. That was built and then reverted in favour of the bridge owning its own
Lark app — simpler, no coupling to the bot's webhook handler, no shared port.

### Agentic mode

Beyond slash commands, plain-language messages route to a Claude tool-use loop with
tools that read Jenkins (build result, stages, console, build list) and read the source
repository directly from GitHub — so the agent can answer "is this build behind the
current dev HEAD?", which needs both sources. The system prompt hard-bans guessing:
commit SHAs must come from a tool call, never be invented, and the authoritative SHA
is parsed from the pipeline's own echo in stage one.

LLM auth follows a precedence chain: a subscription OAuth token, then the auto-refreshed
Claude credentials file, then an API key, then a Groq fallback. Subscription OAuth is
the deployed path. If no Claude credential resolves, the agentic path degrades to a
simpler keyword interpreter rather than failing.

### Approval in chat

A monitor thread polls the pipeline description. When the approval stage reports
`PAUSED_PENDING_INPUT` it posts an interactive card with Approve and Reject buttons.
A user can click, or reply in text — matched against English and Tagalog approval
words.

**A bare "yes" deliberately does not approve.** That footgun was fixed on purpose so an
unrelated "yes" in an active group chat cannot green-light a production deploy.

A dedup set ensures only one monitor thread runs per build regardless of who started
it, so a card is never posted twice. A separate watchdog polls for builds started
directly in the Jenkins UI — without it, such a build would sit paused with nobody
notified, indistinguishable from the pipeline having silently died.

Every trigger and approval is gated on an allowlist of chat and user IDs. An empty
allowlist means allow-any, which is explicitly documented as unsafe for a service that
can promote straight to production.

## MCP server for Claude Code

A separate optional component: an MCP server that lets Claude Code query the pipeline
directly — build status, console logs, stages, the tested commit — without cloning the
repo or re-running gates by hand. Read-only tools are always on; write tools (trigger,
approve, reject) are off unless explicitly enabled, and approval additionally requires
a confirmation argument and a build genuinely paused at the gate.

Transport is stdio, so there is no service to run and no port: Claude Code spawns the
process on demand and kills it when done.

## Operational notes

The bridge binds to a local interface only — nothing external needs to reach it, since it talks
outbound to Lark and to Jenkins. Deploying a change means pulling and restarting through
systemd; running a manual process alongside the service would open a second WebSocket to
the same Lark app and double-fire every message.

Secrets live only in a git-ignored env file on the server, never in code, commits, or
chat. Jenkins credentials are stored in Jenkins' own credential store and referenced by
ID from the pipeline.

There is no automated test suite for the bridge; changes are sanity-checked with the same
two rules CI gates on.
