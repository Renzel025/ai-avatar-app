# Web Recording Analyst

A small web app that turns each automated test run into a page you can ask questions
about. When a provider test finishes, the automation uploads its screen recording and
report, and gets back a link that is posted to the team's Lark group. Opening the link
shows the video beside an AI assistant that has watched the run.

Claude cannot take a video file, so the server cuts up to 40 still frames out of the
recording with ffmpeg and gives those to the model with the report. Answers cite moments
as timestamps, and each timestamp becomes a button that jumps the video to that point.
If Claude is unavailable, Groq answers from the report text alone.

It is built with Python, FastAPI, SQLAlchemy and SQLite, and runs behind nginx under
systemd. Only members of one Lark organisation can log in, through Lark OAuth, and old
videos are deleted automatically after seven days.
