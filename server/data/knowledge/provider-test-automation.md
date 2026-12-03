# Provider Test Automation

## What it does

When a game provider's traffic drops or spikes, an alert card lands in a Lark / Feishu
group. This automation picks that alert up and checks the provider the way a player would:

1. logs into the site,
2. opens one specific game of that provider,
3. confirms the game really loaded,
4. places the minimum bet,
5. confirms the bet in the site's own bet record,
6. posts a report card with a recording back to the same group.

It runs once per alert and then exits. It is a monitoring probe, not a bot that keeps
playing. Each alert is tested twice, one after the other: on Web/PC (desktop Chrome) and
on H5 (Chrome on a real Android phone). The phone test is skipped when no phone is
connected.

It can also test the account itself: login, deposit and withdrawal.

## From alert to test

A monitoring rule compares a provider's traffic in the last 15 minutes with the same
window 45 minutes earlier. A ratio below 0.5 or above 2.0 posts an alert card to the group.

A listener on a Mac reads the group every 10 seconds. It works out what kind of alert it
is, then picks what to test:

- A provider alert tests that provider's chosen test game.
- A per-game alert tests that exact game.
- An account alert (login, deposit or withdrawal) runs the account test.

Alerts carry only ids, and the lobby is searched by title, so ids are first translated to
names from lookup files built from the team's game lists. When one alert lists several
providers or games, the one furthest from a ratio of 1.0 is tested. A per-game alert is
not tested when its id is unknown or shared by several games, because guessing could test
the wrong provider.

The listener then calls a small local runner. The runner starts one test at a time; an
alert that arrives while a run is in progress is refused and not tested.

## Why the listener polls instead of receiving a webhook

The alerting platform can only post messages to chat or mail. Nothing on its side can
call the Mac. So the Mac reads the group itself, and no tunnel, public URL or inbound
access is needed. An earlier design used a Grafana alert rule, a webhook and an n8n
workflow over a private mesh network; this design replaced it.

## One test run, step by step

Both the Web/PC and the H5 test follow the same steps.

1. Open Chrome and start the screen recording.
2. Log in: pass the Cloudflare check, password login, age checkbox. If login fails, report
   and stop.
3. Close reward and promo popups.
4. Open the game from a saved address, or by searching the lobby. If the game is not in
   the lobby, try the provider's next game, up to five.
5. Check that the game loaded. If not, report and stop.
6. Inside the game, a vision model closes popups, presses PLAY and reads the balance.
7. Find the spin button, check it is not the autoplay button, and tap it.
8. Read the balance again.
9. Post the report card early, with the bet history line still pending.
10. Open the account's bet record and wait until this run's bet is listed, up to 5 minutes.
11. Finish the same card: final ticks, summary sentence, a picture of the bet record and a
    Watch recording button.

## How a bet is confirmed

A tap being sent is not proof. Three checks decide the result.

- The spin button is verified before the tap. The candidate must not sit on the autoplay
  button and must be clearly larger than it. If that cannot be confirmed, nothing is
  tapped, because autoplay would start repeated spins.
- The in-game balance is read before and after. An unchanged balance means no bet,
  whatever the tap reported.
- The site's bet record has the final word. The newest row must name this run's game and
  be timestamped after this run's bet step began.

## The report card

The card has four lines: enter the site, enter the provider's game, place bet, and bet
history. Each is a tick, a warning or a cross. The header is green, orange on any warning
and red on any cross.

The ticks come from the run's recorded facts, never from the AI. Claude only writes the
one-sentence summary. The Watch recording button opens the run's video on a separate
recording page.

## How the browser is driven

One Chrome is shared by three tools, one after the other.

- SeleniumBase launches an undetected Chrome and solves the Cloudflare check.
- Playwright handles login, popups, lobby search, the game-loaded check and the bet record.
- Midscene.js with a Gemini vision model clicks inside the game by looking at screenshots.

The game draws everything on a canvas inside a cross-origin iframe, so there are no page
elements to click. Midscene takes a screenshot and asks the vision model where the button
is. If the vision model is overloaded or out of quota, the run moves to a backup model.

Only one of the three tools may be connected to the browser at a time. Two connected at
once ends the run with a "browser has been closed" error.

The H5 test drives the phone's real Chrome over adb. Many H5 controls ignore simulated
clicks, so it sends real taps. Its video is recorded with scrcpy; the desktop video is
recorded with ffmpeg.

## Account tests

A second script tests the account itself on Web/PC and posts one card per run.

- Login: password login, then one-time-code login with the code read from the phone's SMS.
- Deposit: start a small top-up and get the payment QR code. If the wallet phone is
  connected, pay the QR on the phone and check the top-up history. If not, stop at the QR
  code with nothing paid.
- Withdrawal: submit a withdrawal and reload until its status is success.

A deposit alert and a withdrawal alert both run deposit then withdrawal, because a
withdrawal needs a balance. When a history row cannot be read from the page, the
screenshot is shown to Claude, which answers pass or fail. Account alerts have their own
30-minute cooldown.

## What it needs to run

Python 3.11, Node for Midscene, Google Chrome, ffmpeg, the Claude CLI, and adb and scrcpy
for the phone test. On macOS the terminal needs Screen Recording permission, or the video
comes out black. Two processes are left running: the runner and the listener.

A test command posts a fake alert, so the whole chain can be checked without waiting for
real traffic. A dry-run mode parses alerts without starting a run.

## When something goes wrong

- The listener sees alerts but nothing runs: the runner is not up.
- An alert was not tested: another run was in progress, which is expected.
- No H5 report: no phone is connected, or the phone is locked.
- Place bet shows a warning: the balance could not be read, so the bet history line decides.
- Bet history shows a warning: the site listed the bet late, so check the record by hand.
- The video is black: the terminal lacks Screen Recording permission.

## Limits

- Every tested alert places a real minimum bet. An optional cooldown limits this to one
  test per provider or game in a set period.
- The traffic source and the alerting platform are owned by another team and cannot be
  changed from this project.
- The alert thresholds have not yet been checked against a full day of real traffic,
  including the overnight lull.
- The account tests have not yet been run live in this project; their steps come from the
  older hourly-check automation.
