# Projects overview

Renzel Hernandez has built and shipped the following projects. This summary
exists so that broad questions — "what projects have you built?", "what have you
worked on?", "tell me about your work", "what are your projects?" — have
something to match against, since the detailed write-ups describe specifics
rather than announcing themselves as a project list.

## Emergency Flow Automation

An internal Lark (Feishu) bot that automates the P0/P1 incident response workflow
for the OSE/SRE team, replacing a manual SOP. It detects incident declarations in
group chats, opens a Lark meeting with auto-recording, and builds an editable
incident overview card including screenshot OCR and log summarization. Built with
Python and FastAPI, using Claude for triage, deployed on Alibaba Cloud ECS behind
nginx as a systemd service with a dev/prod split through GitHub and Jenkins.

## Encoder Streaming Monitor Automation

Automated monitoring for live-streaming encoders across four production studios.
A scheduled job polls every encoder's API twice a week, records the streaming
config to per-studio spreadsheets, and posts a summary to the operations chat. A
companion Lark bot makes that data queryable in chat. Python on a production
Linux server: cron for the scheduled monitor, systemd for the always-on bot.

## Lark–Jenkins Deployment Automation

A Jenkins CI/CD control plane driven from a Lark group chat. It ships a tested commit
from dev to production with a human approval gate in between — triggered, monitored
and approved in chat rather than in the Jenkins UI. Built with Jenkins declarative
pipelines, a standalone FastAPI ChatOps bridge over an outbound WebSocket, a Claude
tool-use agent for plain-language questions, and an MCP server exposing the pipeline
to Claude Code.

## Hourly checking WEB app important function automation

Unattended scheduled end-to-end testing for a production web application. Every two
hours it drives a real Chrome browser and a real Android phone through login, deposit,
withdrawal and customer-support flows, records the run on video, fills in the team's
results spreadsheet, and posts a report card to the operations chat. Built with Python,
SeleniumBase and Playwright sharing one browser session, adb and scrcpy for the device,
ffmpeg for recording, and Claude as a screenshot-based fallback verifier.

## Alert-Triggered Testing Automation

A monitoring alert that verifies itself. When a provider's traffic drops or spikes
outside its expected range, Grafana fires a webhook that ends in a real browser logging
in, opening that provider's game, placing a minimum bet, and posting the result to the
operations chat. Built with Grafana, Prometheus and Pushgateway in Docker, an n8n
workflow, a private mesh network joining two machines, and a small local endpoint that
holds a PID lock so overlapping alerts cannot start competing runs.

## AI Video Reel Generator (part time project)

A pipeline that generates short-form vertical videos and routes them through a human
approval step before publishing. One command produces a finished 9:16 video with
narration and word-level karaoke captions, posts it to a Lark group as an interactive
card, and publishes to Instagram only if a person presses the button. Claude handles the
three judgement steps — writing the script, selecting and cropping footage, and reviewing
sampled frames of the finished video. Built with Python, FastAPI, ffmpeg, a local
text-to-speech model and local speech recognition used for word alignment rather than
transcription.

## Skills demonstrated across these projects

Python, FastAPI, Jenkins and CI/CD pipelines, Claude and LLM integration, RAG,
MCP servers, test automation with SeleniumBase and Playwright, Android automation
over adb, monitoring and alerting with Grafana and Prometheus, workflow automation
with n8n, media pipelines with ffmpeg, speech synthesis and alignment, Lark/Feishu bot development,
Alibaba Cloud and AWS, nginx, systemd, cron, Linux server administration, Bash
scripting, Jenkins CI/CD, Docker, Terraform, SSL and DNS management, and
monitoring with Grafana, Signoz and Cloudflare.
