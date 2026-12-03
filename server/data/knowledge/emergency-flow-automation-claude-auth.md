# Claude login auth setup

# ***Claude Login Auth Setup Guide***

How this bot uses **Claude** as its LLM through a **subscription login** \(instead of a
pay‑per‑token API key\)\. Written for someone who has never set this up before\.

---

## **1\. Claude in my setup**

The bot needs an AI \(Claude\) to do 6 things:

|Feature|What Claude does|
|---|---|
|Overview|drafts \+ summarizes the incident overview|
|Screenshot OCR|reads text out of pasted screenshots \(image → text\)|
|P0 triage|decides "is this a declaration or a question?"|
|Issue Watch|detects whether an in‑group message is a major P0|
|Grafana request|understands a screenshot request message|
|Log summary|summarizes session / error logs|

To do those, the bot **calls Claude over the internet**\. Claude itself is **not installed**
**on your server** — it runs in Anthropic's cloud \(`api.anthropic.com`\)\. Your server only needs:

1. a **login credential** \(a token\), and

2. the code that sends the request \(already in this repo\)\.

---

## **2\. Flow and diagram of this process**

![lark\_bot\_claude\_flow\_https\.png](Images_attachments/lark_bot_claude_flow_https.png)

Lark and Claude **never talk to each other**\. Your bot talks to both, separately\.

---

## **3\. Two ways to authenticate**

There are two ways to prove "I'm allowed to use Claude\." You only need **one**\.

||**A\. Login token** \(what we use\)|**B\. API key**|
|---|---|---|
|Command to get it|`claude setup-token` or `claude login`|create one in the Anthropic Console|
|Cost model|your **subscription** \(flat monthly\)|**pay‑per‑token**|
|Env variable|`ANTHROPIC_AUTH_TOKEN` \(or a credentials file\)|`ANTHROPIC_API_KEY`|
|Official?|⚠️ **Unofficial** \(see §9\)|✅ Official|

This bot is configured for **A \(login token\)**\. In the logs you'll see `claude_auth=auth_token`\.

---

## **4\. How it works under the hood \(the trick\)**

A subscription login token is meant for the **Claude Code CLI**, not for random apps\.
So to make Anthropic accept it, the bot **makes its request look exactly like a Claude Code**
**request\.** In other words: **the bot imitates Claude Code CLI\.**

It does this by sending the same "fingerprint" Claude Code sends:

```Plaintext
Authorization: Bearer <login token>
anthropic-beta: oauth-2025-04-20,claude-code-20250219    ← required, or you get 401
user-agent: claude-cli/...                               ← looks like the CLI
x-app: cli                                               ← looks like the CLI
system[0] = <Claude Code identity string>                ← required first system block
```

If any of these is missing, Anthropic **rejects** the token \(HTTP 401\)\. This is all handled
for you in the code — you don't write it yourself\. \(See §7\.\)

---

## **5\. Setup from scratch \(step by step\)**

### **Step 1\. **
**Install the Claude Code CLI \(only to get the token\)**

The CLI is only used to **obtain a token**\. It does **not** run alongside the bot\.

```Bash
# install Node.js (CentOS/RHEL example):
curl -fsSL https://rpm.nodesource.com/setup_20.x | sudo bash -
sudo yum install -y nodejs

# install Claude Code:
npm install -g @anthropic-ai/claude-code
claude --version
```

> **Tip:** you can run this on your **laptop** instead of the server, get the token, and
just paste the token into the server's `.env`\. The bot never needs the CLI to run\.

### **Step 2\.**
**Get the login credential \(pick ONE option\)**

**Option A **
**You paste token**** into ****`.env`****:**

```Bash
claude setup-token
```

This logs you in and prints a long token\. Copy it\.

**Option B**
** ****C****redentials file \(auto‑refreshes, better for a 24/7 server\):**

```Bash
claude login
```

This creates `~/.claude/.credentials.json` on that machine \(see §6 \& §8\)\.

### **Step 3\.**
**Configure** `.env`

```Bash
# in /root/lark-ops-ai-dev/.env

# If you used Option A:
ANTHROPIC_AUTH_TOKEN=<the token from setup-token>

# Always set a model (both options need this):
ANTHROPIC_MODEL=claude-sonnet-5      # a current Sonnet/Opus id — NOT an old Haiku id

# Prefer the login token over any API key (default is already 1):
P0_ANTHROPIC_PREFER_OAUTH=1
```

> ⚠️ **Model gotcha:** old API‑key Haiku model ids return **404** on login auth\. Use a
current **Sonnet or Opus** model id\.

> ℹ️ **No pip install needed for Claude** — the bot talks to Claude with plain HTTP
\(`requests`\), which is already in `requirements.txt`\. There is no Anthropic SDK to install\.

### **Step 4\.**
**Restart and verify**

```Bash
systemctl restart lark-ops-ai

# check the startup log (since the last restart):
journalctl -u lark-ops-ai --since "$(systemctl show -p ActiveEnterTimestamp --value lark-ops-ai)" \
  | grep -i "claude_auth\|anthropic"
```

You want to see **`claude_auth=auth_token`** \(Option A\) or **`oauth_file`** \(Option B\)\.
When a feature actually calls Claude you'll also see:

```Plaintext
anthropic_chat_once: model=... auth=auth_token
```

---

## **6\. How ****`~/.claude/.credentials.json`**** is created**

This file is created by **`claude login`** \(the CLI\), **not** by the bot\. The login is a
standard OAuth "PKCE" browser flow:

```Plaintext
Claude login
CLI opens a browser to Anthropic's login page
You log in with your subscription and approve
Anthropic sends back an authorization code
The CLI exchanges that code for an access token + refresh token
The CLI saves them to ~/.claude/.credentials.json
```

The file looks like this:

```JSON
{
  "claudeAiOauth": {
    "accessToken": "sk-ant-oat...",    // short-lived, used for each request
    "refreshToken": "sk-ant-ort...",   // long-lived, used to get a new access token
    "expiresAt": 1785000000000         // when the access token expires (ms)
  }
}
```

**The bot only reads and refreshes this file** — when the access token is about to expire,
the bot uses the `refreshToken` to fetch a new one and writes it back\. The bot never creates
the file; `claude login` does\.

---

## **7\. Key notes in the code \(for developers\)**

Two files make login auth work\. **Do not change the four things below** — they are the parts
that make the whole thing function\.

### A\. Making Claude accept the token — `p0_logic/anthropic_client.py`

- `_apply_oauth_headers()` adds the required headers:
`anthropic-beta: oauth-2025-04-20,claude-code-20250219`, `user-agent: claude-cli/...`, `x-app: cli`\.

- `_build_system()` puts the **Claude Code identity** as the **first system block**\.

- Remove either one → Anthropic returns **401**\.

### B\. Auto‑refreshing the token — `p0_logic/claude_oauth.py`

- `_CLAUDE_CODE_OAUTH_CLIENT_ID = "9d1c250a-e61b-44d9-88ed-5944d1962f5e"` — Claude Code's
fixed **public** client id \(same on every install\)\. Needed for refresh; change it → `invalid_client`\.

- `_OAUTH_TOKEN_URL = "https://console.anthropic.com/v1/oauth/token"` — the refresh endpoint\.

### Auth precedence \(which credential wins\)

```Plaintext
ANTHROPIC_API_KEY (only if set and P0_ANTHROPIC_PREFER_OAUTH is off)  → x-api-key
ANTHROPIC_AUTH_TOKEN / CLAUDE_CODE_OAUTH_TOKEN                        → Bearer (auth_token)
~/.claude/.credentials.json                                          → Bearer (oauth_file, auto-refresh)
```

**As a developer using this, you only ever do:** set a token \(Step 2–3\) and a valid model\.
Everything above is already wired\.

---

## **8\. Verify what is configured \(no secrets printed\)**

```Bash
# which auth variables are set (prints names only, not values):
grep -oE "^(ANTHROPIC_AUTH_TOKEN|CLAUDE_CODE_OAUTH_TOKEN|ANTHROPIC_API_KEY|ANTHROPIC_MODEL)=" \
  /root/lark-ops-ai-dev/.env

# is there a credentials file (Option B)?
ls -la ~/.claude/.credentials.json 2>/dev/null
```

---

## **9\. Troubleshooting**

|Symptom|Likely cause|Fix|
|---|---|---|
|`401` on Claude calls|login token expired, or OAuth headers stripped|re‑run `claude setup-token` / `claude login`; don't edit `_apply_oauth_headers`|
|`404` on Claude calls|using an old Haiku model id on login auth|set `ANTHROPIC_MODEL` to a current Sonnet/Opus id|
|`invalid_client` on refresh|the hardcoded client id was changed|restore `_CLAUDE_CODE_OAUTH_CLIENT_ID`|
|No `claude_auth=` in logs|it only prints at startup, or the feature that logs it is off|check the log **since the last restart**, or verify `.env` \(§8\)|
|Features silently degraded|no working Claude auth|features fall back to regex/skip — set a token|

Static tokens from `setup-token` **expire**; when they do, all 6 features stop until you
re‑generate the token\. The `credentials.json` path \(`claude login`\) **auto‑refreshes**, so it
needs no manual maintenance — prefer it for a long‑running server\.

---

## **10\. Important: this is an unofficial technique ⚠️**

Using a **subscription login** for an automated bot works by **imitating Claude Code**
\(§4\)\. Be aware:

- It is **not** officially supported by Anthropic for third‑party apps\.

- It may **break** if Anthropic changes the OAuth flow, headers, or model ids\.

- It may conflict with the subscription's terms \(subscriptions are meant for interactive use\)\.

The **official** way for an application is `ANTHROPIC_API_KEY` \(pay‑per‑token\)\. It costs more
but is supported and stable\. Choose based on how critical stability is for your deployment\.

---

## **11\. Summary**

1. Claude runs in Anthropic's cloud; the bot **calls it over HTTP**\. Nothing is "installed\."

2. We authenticate with a **subscription login token**, not an API key\.

3. It works by **imitating Claude Code CLI** \(special headers \+ identity block\)\.

4. Setup: install Claude Code CLI → get a token \(`setup-token` or `login`\) → put it in `.env`
with a valid model → restart → verify `claude_auth=auth_token`\.

5. `~/.claude/.credentials.json` is created by `claude login` and **auto‑refreshes**; the bot
only reads/refreshes it\.

6. This is **unofficial**; the official path is an API key\.

