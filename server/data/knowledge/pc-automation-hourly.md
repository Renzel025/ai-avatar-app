# Hourly checking WEB app important function automation (browser + Android device)

Unattended scheduled end-to-end automation for a production web application. Every two
hours it drives a real Chrome browser and a real Android phone through the full player
journey — login, deposit, withdrawal, and customer support — records the run on video,
fills in the team's results spreadsheet, and posts a report card to a Lark group chat.

The schedule matches the QA team's two-hour shift slots, so each run lands in its own
shift tab of the day's workbook.

## Why it is built this way

Each design choice answers a specific constraint:

**The site sits behind a bot challenge.** Rather than fight it, the automation drives a
real, installed Google Chrome rather than a bundled or headless browser, which is what
lets the challenge resolve normally.

**Two browser libraries, one tab.** SeleniumBase opens the real browser; Playwright then
attaches over the same debugging endpoint that session already exposes. Both libraries
drive one shared Chrome tab — SeleniumBase for the launch and challenge handling,
Playwright for precise and fast DOM interaction.

**Login and payment need a real device.** OTP login needs a real phone number and the
deposit step needs a real wallet app, so an Android handset stays connected and is driven
over `adb`: polling the SMS inbox until a fresh code arrives, pushing the payment QR image
into device storage, unlocking the wallet, scanning the code from the gallery, and
confirming.

**Reviewers need to see the phone too.** The device screen is mirrored onto the machine
and the windows are arranged programmatically — browser on the left, phone on the right —
before recording starts, so one video shows both halves of every action.

**A stale selector is not the same as a broken feature.** When an expected status element
is missing, the step is not failed immediately: a screenshot is passed to Claude through
a locally authenticated CLI as a second opinion. This catches the common case where the
product still works and only the markup moved.

## What one run does

1. **Lock check.** A run refuses to start if a previous run's lock file is still held by
   a live process, so two runs never contend over the same browser, phone, or report file.
2. **Start recording** the configured display.
3. **Warm-up check** — open a page, navigate, confirm a healthy response before the real
   flow begins.
4. **OTP login** — submit the phone number, request a code, poll the device's SMS inbox
   over `adb` until a new code appears, and enter it.
5. **The suite**, in one continuous browser-plus-phone session:
   - Password login on a fresh session, challenge solve, announcement cleanup.
   - **Callback request** through the support widget, including its captcha.
   - **Live agent chat** — wait for the third-party chat widget's iframe, send a message
     and an image attachment.
   - **Deposit** — open the top-up modal, choose an amount and wallet, screenshot the
     payment QR, push it to the device, pay in the wallet app, return.
   - **Transaction history** — filter to the deposit and confirm a success record, with
     the screenshot verifier as fallback.
   - **Withdrawal** — request a maximum-amount withdrawal, confirm, then poll for up to
     roughly twenty-five minutes for the status to settle, again with a verifier fallback
     on timeout.
   - Every step's pass or fail is recorded against the spreadsheet's row numbers and
     written to a results file for the reporting stage.
6. **Cleanup always runs**, success or failure: stop the recorder, then read the results
   file, open or create the day's workbook from a template, fill in the current shift's
   tab with start and end times and every result, upload the recording and the workbook
   to the team's shared drive, and post a report card linking to both.
7. **Release the lock.**

Manual identity-verification rows are deliberately left blank — a human still does that
part, and the report card says so.

## Design details worth noting

**Reruns replace rather than duplicate.** Uploading the day's workbook a second time
replaces the existing sheet instead of creating a second copy, tracked through a small
state file. Without that, a day with several reruns would leave the team guessing which
sheet was current.

**Cleanup is unconditional.** The recorder is stopped and the report is posted whether the
suite passed, failed, or crashed — a failed run that reports nothing is indistinguishable
from a run that never fired.

**Earlier single-flow prototypes are kept but not invoked.** The deposit, withdrawal, and
support flows each began as standalone scripts before being combined into one continuous
session; they remain in the repository for reference.

## Platform notes

The project targets macOS specifically — it depends on the system scheduler, native APIs
for detecting monitor bounds and positioning windows, and Homebrew for the tooling.

Setup is scripted for a fresh machine: install the dependencies and browser, create the
virtual environment, copy the environment template, and generate a scheduler entry
pointing at that machine's actual path. Two things are deliberately left manual because
macOS blocks scripting them — pairing the phone, and granting full-disk, screen-recording
and accessibility permissions.

One practical trap: the repository must live outside the protected user folders, which
otherwise require an additional permission grant.

Credentials and per-machine configuration live in a git-ignored environment file, never in
code.
