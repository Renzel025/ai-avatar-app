# Alert Incident Response (alert-ir-bot)

A Python and FastAPI service that turns an alert in the team's Lark group into one tracked
incident, and makes sure a person either clears it or gets paged through PagerDuty. It
never drops an alert: when anything is unclear or fails, it pages.

A policy file decides which alerts page at once and which wait for a named check person,
and for how long. Each PagerDuty incident gets exactly one Lark card that changes colour as
the incident moves (triggered, acknowledged, escalated, resolved) and carries the buttons
people use to decide. PagerDuty status comes back to the card through Zoho Flow, so the
card never shows a state PagerDuty has not confirmed.

It runs as one Docker container behind nginx, with a single SQLite file for state. Claude
adds a short note to each card as commentary only; it never makes the paging decision.
