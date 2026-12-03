# Hourly checking WEB app important function automation

Unattended, scheduled end-to-end testing for a production web app. Every two hours it
drives a real Chrome browser *and* a real Android phone through sign-up and login,
deposit, withdrawal, and customer-support flows, then records the run on video, fills
in the team's results spreadsheet, and posts a report card to the operations chat.

The phone is the interesting part. OTP login and the deposit step need a real device, so
an Android handset stays connected and is driven over `adb`: reading the SMS inbox for
the login code, pushing the payment QR into its storage, and tapping through the wallet
app. Its screen is mirrored alongside the browser so a reviewer sees both halves in one
recording.

Two libraries share a single Chrome tab. SeleniumBase opens a real installed browser,
and Playwright attaches over the same debugging endpoint for faster DOM work. When a
selector goes stale but the feature still works, a screenshot is passed to Claude as a
second opinion before the step is marked failed.
