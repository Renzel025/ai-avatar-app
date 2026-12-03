# Encoder Streaming Monitor Automation

Automated monitoring for live-streaming encoders across four production studios.
A scheduled job polls every encoder's API twice a week, records the streaming
config to per-studio spreadsheets, and posts a summary to the operations chat
showing which encoders responded and which were unreachable. Previously config
drift or a dropped encoder went unnoticed until a game table had a visible
streaming fault.

A companion Lark bot makes that data queryable in chat: last-run status per
studio, a live re-check of unreachable encoders, and per-encoder stream field
lookups, so nobody has to open a spreadsheet.

Python on a production Linux server: cron for the scheduled monitor, systemd for
the always-on bot, and split env files so the two never share credentials.
