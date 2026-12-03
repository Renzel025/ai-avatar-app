# Web Recording Analyst

A FastAPI app that receives the screen recording of each Casino Plus provider test run, stores it, and serves one page per run at /r/<slug> with the video and an AI assistant that answers questions about that run from frames cut out of the video.

## Flow chart

A run goes through two phases. First the test automation uploads the video and gets a link back. Later a teammate opens that link, logs in with Lark, and asks the assistant about the run.

The life of one recording. Green rounded boxes are access checks. Dashed boxes run in the background: frame cutting starts after the upload has been answered, and the retention sweep runs on its own thread every hour.

## Routes

A single HTTP middleware protects everything. A route is reachable without a session only if _is_open lists it, so new routes are protected by default.

- Method and path | Access | What it does

- GET / | Session | List of the newest 200 recordings.

- GET /r/{slug} | Session | The page for one run: video and assistant. Logs who opened it.

- POST /api/recordings | Upload token | Receives a run from the test automation and returns its link.

- GET /api/recordings/{slug} | Session | Status JSON. The page polls it every 3 s while frames are pending.

- POST /api/recordings/{slug}/chat | Session | One question to the assistant. Returns {reply, provider}.

- GET /media/… | Session | The video files. Mounted only when STORAGE_BACKEND=local.

- GET /login | Open | Login page with the Lark button.

- GET /auth/lark | Open | Starts the OAuth redirect to Lark.

- GET /auth/lark/callback | Open | Finishes the login and sets the session cookie.

- GET /logout | Session | Clears the session cookie.

- GET /healthz | Open | Returns {"ok": true}.

- GET /static/… | Open | CSS and JavaScript.

Without a session, pages redirect to /login?next=… and paths under /api/ or /media/ answer 401. If the Lark app is not configured, every protected route answers 503.

Source: app/main.py

## Upload API

POST /api/recordings takes multipart/form-data with the header X-Auth-Token equal to INGEST_API_TOKEN.

- Field | Required | Meaning

- video | Yes | The mp4 file.

- title | No | The Lark card title. Cut to 255 characters.

- report | No | The card text with the ✅/❌ checklist. The assistant reads it.

- summary | No | The run's summary text.

- facts | No | JSON from last_run_results.json. Must parse, or the upload answers 422.

- variant | No | desktop, phone or h5. Cut to 16 characters.

- status | No | pass, fail or warn. Anything else is ignored and the status is worked out from the report.

- duration_seconds | No | Run duration as a number.

The response is {"id": "<slug>", "url": "<PUBLIC_BASE_URL>/r/<slug>"}. It is sent before frames are cut, so the automation is not kept waiting.

### Status from the report

When no valid status is sent: any ❌ in the report means fail, otherwise any ⚠️ means warn, otherwise pass. An empty report gives unknown.

### Errors

- 503 when INGEST_API_TOKEN is empty. Uploads are disabled.

- 401 when the token does not match.

- 422 when facts is not JSON.

### Manual upload

.venv/bin/python scripts/upload_recording.py video.mp4 \
--results last_run_results.json \
--title "Web/PC automatic testing for provider: JILI"

The script makes the same call as the test automation and prints the link. It reads RECORDING_ANALYST_URL and INGEST_API_TOKEN from the environment or .env.

Source: app/main.py (api_upload), scripts/upload_recording.py

## Log in with Lark

- A visitor without a session is redirected to /login.

- /auth/lark creates a random state, stores it in the ra_lark_state cookie for 10 minutes, and redirects to accounts.larksuite.com.

- Lark sends the visitor back to /auth/lark/callback with a code and the state. The state must match the cookie.

- _lark_user(code) exchanges the code for a token and asks Lark's user_info endpoint who the user is.

- The user's tenant_key must equal LARK_TENANT_KEY. Other organisations are refused with 403.

- The app sets the ra_session cookie, valid for 30 days, and redirects to the page first asked for.

The session cookie is a base64 JSON payload (open_id, name, expiry) plus an HMAC-SHA256 signature made with LARK_APP_SECRET. Rotating the secret logs everyone out. The next target only accepts same-site paths.

First-time setup: leave LARK_TENANT_KEY empty, log in once, and the login page shows the value to put in .env.

Source: app/main.py (require_login, lark_start, lark_callback). Setup walkthrough: SERVER_SETUP.md

## Frames

Claude cannot take a video file, so the app cuts still images out of the recording.

- At most 40 frames, at least 2 seconds apart. The interval is max(2, ceil(length / 40)) seconds.

- Each frame is taken by its own ffmpeg seek, so its timestamp is exact. Frames are 960 px wide.

- The timestamp lives in the file name: f_<index>_<milliseconds>.jpg. list_frames reads it back.

- There is no frames table. The folder data/frames/<slug>/ is the source of truth.

- Frames are also tiled into 3×2 contact sheets, sheet_01.jpg onward, for the CLI assistant path.

frames_status moves from pending to ready or failed, and to expired once retention has deleted the video. On failure the error text is kept in frames_error.

Source: app/frames.py, app/main.py (_extract_frames)

## Assistant

Each question goes through a chain of providers. The first one that is configured and answers wins.

The provider chain. The highlighted step is the one in use on the Mac and on the server. If no provider can answer, the chat route responds 503 with the reason.

- Provider | Used when | What it sees

- Anthropic SDK | ANTHROPIC_API_KEY is set or an ant auth login profile exists. Switched off for the rest of the process after the first authentication error. | The report and every frame as an image block in a fixed first turn, marked for prompt caching.

- claude -p | The claude command is on PATH. | The report in the prompt and the contact sheets, read with the Read tool. All other tools are off. Runs inside the frames folder.

- Groq | GROQ_API_KEY is set. | The report only. It is told to say the video view is unavailable.

### Setup token handling

A token from claude setup-token (it starts with sk-ant-oat) set as ANTHROPIC_AUTH_TOKEN is removed from the environment when the module loads, so the SDK does not use it. It is handed to the claude command as CLAUDE_CODE_OAUTH_TOKEN instead.

### Timestamps in replies

The system prompt tells the model to write moments as [m:ss], for example [0:42]. assistant.js turns each one into a button that seeks the video. Change both sides together.

### Limits

- A message can be up to 2000 characters.

- Chat history is kept in the browser and sent with each request. The server keeps the last 8 turns and makes sure they start with a user turn.

- The SDK reply is capped at 4000 tokens and the Groq reply at 600.

- The CLI call times out after 240 s. nginx proxy_read_timeout is 300 s to leave room for it.

Voice input and reading replies aloud use the browser's Web Speech APIs. The 3D robot is drawn with three.js.

Source: app/assistant.py, app/static/assistant.js, app/static/robot.js, deploy/nginx.conf.example

## Retention

A daemon thread starts with the app and runs purge_expired() every hour. For each recording older than RETENTION_DAYS it deletes the local video, the OSS object when OSS is used, and the frames folder. It then sets frames_status="expired" and video_key=None.

The row and its report stay, so an old link still opens and says the video was deleted. The default is 7 days. Set RETENTION_DAYS=0 to keep videos forever.

Source: app/retention.py

## Data model

One table, recordings, in SQLite at data/recorder.db by default.

- Column | Type | Meaning

- id | Integer | Primary key.

- slug | String(32) | Random id used in /r/<slug>, so links cannot be guessed by counting.

- created_at | DateTime | Naive UTC. Shown in DISPLAY_TZ by the local template filter.

- title | String(255) | The Lark card title.

- variant | String(16) | desktop, phone or h5.

- status | String(16) | pass, fail, warn or unknown.

- report_text | Text | The card body.

- summary | Text | Run summary.

- facts_json | Text | Facts as sent by the automation. Read through the facts property.

- duration_seconds | Float | Run duration reported by the automation.

- video_key | Text | Storage key such as recordings/<slug>.mp4. Empty after retention.

- frames_status | String(16) | pending, ready, failed or expired.

- frames_error | Text | Why frame cutting failed.

- frame_count | Integer | How many frames were cut.

- frame_interval | Float | Seconds between frames.

- video_seconds | Float | Real video length from ffprobe.

Source: app/models.py, app/db.py

## Configuration

Settings come from .env in the project root. Copy .env.example to start.

- Variable | Default | Purpose

- PUBLIC_BASE_URL | http://127.0.0.1:8000 | Base of the links posted to Lark and of the OAuth redirect URL.

- INGEST_API_TOKEN | empty | Shared secret for uploads. Empty disables uploads.

- LARK_APP_ID, LARK_APP_SECRET | empty | Lark app credentials. Without them the site answers 503.

- LARK_TENANT_KEY | empty | The one Lark organisation allowed to log in.

- DISPLAY_TZ | Asia/Manila | Time zone for dates on pages.

- DATA_DIR | ./data | Holds videos, frames and the SQLite file.

- DATABASE_URL | SQLite in DATA_DIR | SQLAlchemy database URL.

- STORAGE_BACKEND | local | local serves videos at /media. oss uses Aliyun OSS and needs oss2.

- LOCAL_STORAGE_DIR | DATA_DIR/videos | Where local video copies are kept.

- OSS_ENDPOINT, OSS_BUCKET, OSS_ACCESS_KEY_ID, OSS_ACCESS_KEY_SECRET | empty | OSS connection.

- OSS_URL_EXPIRES | 3600 | Lifetime in seconds of signed OSS video URLs.

- RETENTION_DAYS | 7 | Age at which videos and frames are deleted. 0 turns it off.

- ANTHROPIC_API_KEY | empty | Console key for the SDK path.

- ANTHROPIC_AUTH_TOKEN | empty | A claude setup-token token, passed to the CLI path.

- ANTHROPIC_MODEL | claude-opus-5-5 | Model for the SDK path.

- CLAUDE_CLI_MODEL | same as ANTHROPIC_MODEL | Model for the CLI path.

- CLAUDE_BIN | claude | Name or path of the CLI.

- GROQ_API_KEY | empty | Enables the Groq fallback.

- GROQ_MODEL | llama-3.3-70b-versatile | Model for the Groq fallback.

Source: app/config.py, app/assistant.py, .env.example

## Run and test

ffmpeg and ffprobe must be on PATH. There is no build step.

.venv/bin/pip install -r requirements.txt
.venv/bin/python -m uvicorn app.main:app --reload --port 8000   # dev server
.venv/bin/python -m pytest -q                                     # all tests
.venv/bin/python -m pytest tests/test_recordings.py::test_upload_needs_token -q

Production runs uvicorn on 127.0.0.1:8020 under systemd, behind nginx, with a 200 MB upload limit. See DEPLOY.md for the commands and SERVER_SETUP.md for the explained walkthrough.

The 13 tests in tests/test_recordings.py cover upload, frame extraction, the context sent to Claude, the login lock, the Lark flow, and retention.

## Module map

- File | Role

- app/main.py | The FastAPI app: routes, login middleware, Lark OAuth, upload, background frame job.

- app/config.py | Loads .env and exposes settings as module constants.

- app/db.py | SQLAlchemy engine and session. init_db creates the table.

- app/models.py | The Recording model.

- app/storage.py | Local and OSS video storage, and video_url.

- app/frames.py | Frame extraction, contact sheets, frame listing.

- app/assistant.py | System prompt and the provider chain.

- app/retention.py | Hourly deletion of old videos and frames.

- app/templates/ | Jinja pages: list, recording, login, assistant panel.

- app/static/ | assistant.js (chat, voice, seek buttons), robot.js (3D robot), styles.

- scripts/upload_recording.py | Manual upload and reference client.

- deploy/ | Example nginx and systemd files.

## Things to know before changing code

- No migrations. The schema is made with create_all. A new column on Recording will not appear in an existing data/recorder.db.

- Python 3.8 on a staging server. Use typing.List and Optional, not list[str] or X | Y.

- Config is read at import. Tests set environment variables and then reload config, db, storage, frames, assistant, main in that order. A new module that reads config at import must join that list.

- A local video copy is always kept, even with OSS, because frames are cut from it.

- Keep the SDK context identical between questions. The first user turn is cached, and any change to it loses the cache.

- Static files go through the asset() template helper, which adds the file's modified time as ?v=.
