# Emergency Flow Automation

An internal Lark (Feishu) bot that automates the P0/P1 incident response workflow
for the OSE/SRE team, replacing a manual SOP. It detects incident declarations in
group chats using regex plus a Claude fallback for ambiguous phrasing, opens a
Lark meeting with auto-recording, and builds an editable incident overview
card, including screenshot OCR and log summarization, that gets posted to the group.

It also handles the busywork around an incident: 48-hour deployment status
notices, periodic core-metrics dashboard screenshots, and slash commands that
resolve and page whoever is currently on duty for a given team, service, or game.

Deployed on Alibaba Cloud ECS behind nginx with Let's Encrypt SSL, running as a
systemd service (FastAPI + uvicorn), with a dev/prod split shipped through GitHub
and Jenkins.
