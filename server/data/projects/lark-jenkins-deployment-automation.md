# Lark–Jenkins Deployment Automation

A Jenkins CI/CD control plane for an internal incident-response bot, driven entirely
from a Lark group chat. It ships a tested commit from dev to production with a human
approval gate in between, triggered, monitored, and approved without anyone opening
the Jenkins UI.

The pipeline tests the dev commit behind a hard gate, merges it into the prod
repository, deploys the dev server, then pauses for approval before touching
production. Promotion is a merge rather than a force-push, so prod-only commits
survive.

A standalone FastAPI bridge connects outbound to Lark over a WebSocket, so there is no
public webhook or open port. It posts an interactive approval card when the pipeline
pauses, deduplicates redelivered messages so a build can never double-fire, and routes
plain-language questions to a Claude tool-use loop that reads Jenkins and GitHub
directly. A companion MCP server exposes the same pipeline to Claude Code over stdio.
