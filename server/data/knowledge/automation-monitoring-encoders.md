# Automation to monitor streaming data/config for Baccarat encoders

This documentation describes the architecture of this automation, how it works,
and how it was deployed.

## How it works

A scheduled script sends a notification to the operations Lark group chat every
Tuesday and Thursday at 7:00 AM.

When triggered, the script collects information from the encoders through API
calls and stores the required data in per-studio spreadsheets. That recorded
data is then used by a companion bot for monitoring and reporting.

### Notification

The notification lists the encoders that were successfully recorded, alongside
the encoders that were unreachable when the script attempted to retrieve their
data. That split is the useful part — an unreachable encoder is the early signal
that something needs attention before it shows up as a visible streaming fault.

### Bot commands

Mention the bot and type the command.

- **update** — shows recorded / not-recorded status per studio and tab, from the
  last monitor run.
- **curl** — re-curls every unreachable encoder and reports which are now
  reachable and which are still down. This runs live rather than reading the
  last snapshot.
- **pc** / **sdk** — lists recorded / not-recorded encoders for that tab.
- **pc \<encoderID\>** / **sdk \<encoderID\>** — returns the recorded detail for
  one encoder, including the Agora and TRTC SDK fields (room ID, user ID, app
  ID, private map key, user signature) across all three streams: mainstream,
  substream1, substream2.
- **usersig \<encoderID\>** — returns one specific field for all three streams,
  read live from the encoder rather than from the recorded snapshot. Also works
  with `userid`, `sdkappid`, `privatemapkey`, and `roomid` — combine the field
  name with the encoder ID.

Recorded data is written to one spreadsheet per studio, with separate tabs per
encoder type.

## Setup

### Scripts

SSH to the production server.

Install prerequisites:

```
sudo yum install -y git python38
```

Clone the repository into `/opt` and change into it. Create the env files from
the shipped templates, and lock their permissions down since they will hold
credentials:

```
cp encoder_monitor.env.example encoder_monitor.env && chmod 600 encoder_monitor.env
cp lark_ai_bot.env.example     lark_ai_bot.env     && chmod 600 lark_ai_bot.env
```

### Lark custom app

Create a custom app in the Lark Developer Console and locate its credentials
section. Copy the App ID and App Secret into both env files.

**Permissions and scopes** — add these scopes in the developer console:

`im:message`, `im:message:send_as_bot`, `im:message.reaction:write`,
`im:message.group_at_msg:readonly`, `im:message.p2p_msg:readonly`,
`sheets:spreadsheet`

**Events and callbacks** — add the event `im.message.receive_v1`.

Enable the bot feature, then add the bot to the target group chat. Each studio
spreadsheet also needs the custom app granted access, otherwise the monitor
cannot write to it.

### Monitor configuration — `encoder_monitor.env`

Holds every setting the monitor needs: Lark credentials, encoder login
credentials, and the list of studios to monitor.

```
export LARK_APP_ID="<app-id-from-lark-developer-console>"
export LARK_APP_SECRET="<app-secret-from-lark-developer-console>"
export LARK_CHAT_ID="<target-group-chat-id>"
export ENCODER_USER="<encoder-username>"
export ENCODER_PASS="<encoder-password>"

export LARK_STUDIOS="
<studio-name>|<spreadsheet-token>|<sheet-tab-token>|<sheet-tab-token>
...one line per studio...
"
```

To find each sheet tab token for a spreadsheet:

```
python3 encoder_monitor.py list-tabs <spreadsheet-token>
```

### Test the monitor, then schedule it

The monitoring script `encoder_monitor.py` is executed through a wrapper,
`run_monitor.sh`. The indirection exists because the project uses two separate
env files — the wrapper loads the monitor's environment before invoking Python,
so the monitor and the bot never share a credential set:

```
cd "$(dirname "$0")" || exit 1
set -a; . ./encoder_monitor.env; set +a
exec python3 encoder_monitor.py
```

Make it executable and run it once by hand before scheduling:

```
chmod +x run_monitor.sh
./run_monitor.sh
```

Once that works, schedule it. The plan calls for Tuesday and Thursday at 6:59 AM:

```
(crontab -l 2>/dev/null; echo "59 6 * * 2,4 /opt/<app>/run_monitor.sh >> /opt/<app>/monitor.log 2>&1") | crontab -
```

```
59 6 * * 2,4
│  │ │ │ └── day of week: 2=Tue, 4=Thu  (0=Sun … 6=Sat)
│  │ │ └──── month: any
│  │ └────── day of month: any
│  └──────── hour: 6
└─────────── minute: 59
```

Confirm it registered with `crontab -l`.

### Set up the bot

The bot responds in the group chat. Create a virtualenv and install
dependencies:

```
python3.8 -m venv /opt/<app>/botenv
/opt/<app>/botenv/bin/pip install -r requirements.txt
```

Fill in the bot's own env file (`lark_ai_bot.env`) with its App ID and secret.

The bot runs as a systemd service so it stays up across reboots:

```
sudo cp lark-ai-bot.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now lark-ai-bot
sudo systemctl status lark-ai-bot
```

Follow its logs with `journalctl -u lark-ai-bot -f`, and restart with
`sudo systemctl restart lark-ai-bot`.

**Optional LLM replies** — the bot can answer conversationally instead of only
responding to fixed commands. Add AI credentials to its env file and restart:

```
export CHAT_MODE="llm"
export OPENAI_API_KEY="<api-key>"
export OPENAI_BASE="<api-base-url>"
export OPENAI_MODEL="<model-name>"
```

## Engineering notes

- Two env files rather than one, loaded by separate entry points, so the
  scheduled monitor and the long-running bot hold only the credentials they
  each need.
- The monitor is stateless and cron-driven; the bot is a persistent systemd
  service. They share the spreadsheets as the handoff point rather than talking
  to each other directly, which means either can fail without taking the other
  down.
- Bot commands split into two classes: those that read the last recorded
  snapshot (fast, no encoder contact) and those that hit the encoders live
  (`curl`, `usersig`). Keeping that distinction explicit in the command set
  avoids surprising the operator with a slow call.
