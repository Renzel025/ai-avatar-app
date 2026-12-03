# Alert-Triggered Testing Automation

A monitoring alert that verifies itself. When a provider's traffic drops or spikes
outside its expected range, the alert does not just notify a human, it triggers the
end-to-end browser automation against that specific provider and reports back what
actually happened.

The chain, end to end:

```
Prometheus metric (provider distribution)
  -> Grafana alert rule (fires on drop or spike)
  -> notification policy -> webhook contact point
  -> private mesh network between the server and the Mac
  -> n8n workflow (Webhook -> IF status == firing -> HTTP Request)
  -> a small local HTTP server on the Mac
  -> the automation launches: login, find the game, place a minimum bet,
     summarise with an LLM, post to the operations chat
```

Two machines are involved throughout: a server running Grafana, Prometheus and
Pushgateway in Docker, and a Mac running n8n, the trigger endpoint, and the browser
automation itself.

## Why the pieces are what they are

**A private mesh network instead of a tunnel.** The original plan was a Cloudflare
Tunnel, but the domain it needed sat on an account without access. A mesh VPN needs no
domain and no inbound firewall rules at all: both sides connect outbound and traverse
NAT, so nothing had to be opened on the server's security group.

**A tiny local HTTP server instead of n8n running the script.** This version of n8n has
no command-execution node, so a minimal Python HTTP endpoint bound to loopback fills the gap.
It launches the run in the background and answers immediately, because the automation
takes minutes and the caller only needs confirmation that it started.

**A PID lock rather than a queue.** Two alerts landing close together would start two
browser sessions logging into the same account, which interfere with each other. Before
starting, the endpoint checks for an existing lock, verifies the recorded process is
still alive, and returns a "skipped" response instead of starting a second run. The lock
carries the real subprocess PID and is cleared when that process exits.

**The headless browser path, not the phone path.** A parallel automation drives a real
Android device, but that needs the phone unlocked, connected, and with a browser already
open. None of that can be guaranteed when an alert fires unattended at an arbitrary
hour, so the alert-triggered path launches its own fresh browser with no device
dependency.

## Gotchas that cost real debugging time

These are the failures that produced no error anywhere useful, recorded so they do not
have to be rediscovered.

**The alert never fired, because of the pending period.** Grafana's default requires the
condition to hold continuously for a full minute before a rule flips to Firing. The
simulated drop and spike phases each last about twenty seconds, so the rule went briefly
abnormal and back to normal without ever firing. Set the pending period to zero for
testing.

**A one-sided threshold cannot work here.** The normal baseline already sits above any
sensible low threshold, so the rule needs an "outside range" condition with both bounds
rather than a single "is above".

**Three notification-policy settings each masked the next.** First, the default policy
had no contact point at all, even though the alert rule itself had one selected — with
no specific routes, everything fell through to that empty default and was delivered
nowhere. Second, the default thirty-second group wait meant a twenty-second event could
resolve before anything was sent. Third, the five-minute group interval silently
throttled everything in between: two notifications arrived exactly five minutes apart
and every trigger between them did nothing. Not broken, throttled.

**Grafana's own "Test" button proves nothing about the payload.** It sends a generic
fake alert with no provider label at all, so it validates the network path and nothing
about the logic that extracts which provider fired. Only a real alert produces a real
payload.

**Loopback means something different inside a container.** The n8n workflow's HTTP
request has to address the host by Docker's special host hostname, not `127.0.0.1` —
inside a container, loopback is the container's own, and pointing at it produces a
connection-refused error even though the server on the host is running perfectly.

**The mesh VPN broke unrelated services on the server.** Once it was active, an existing
bot on the same box started failing to resolve external domains entirely. The cause was
not routing but DNS: the VPN takes over the system resolver to support its own internal
hostname lookups, and without a fallback resolver configured, all normal internet name
resolution on that box broke. Telling it not to override DNS restored everything, which
is safe here only because this pipeline addresses the Mac by raw mesh IP and never by an
internal hostname.

**Publishing is not saving.** This n8n version merges save and activate into one action,
and the live webhook runs whichever version was last published. New nodes were added
repeatedly while the webhook kept running the old bare version.

**A box may not be able to reach its own public address.** Running a push script that
targets the server's own public IP from the server itself can hang, because some cloud
security groups block that path. Use loopback when running on-box.

## Operational notes

Six things have to be up at once — the server's Docker stack and mesh client, and the
Mac's Docker, mesh client, and trigger endpoint. If any one is down the chain breaks
silently in the middle, with no visible error on the alerting side; it simply looks like
the notification did nothing.

A sanity-check sequence exists from cheapest to most expensive: confirm the alerting
service answers over the mesh, post directly to the trigger endpoint to prove it is
listening, then run the traffic simulator for a genuine end-to-end proof.

Everything is currently tuned for fast feedback rather than accuracy — short scrape,
evaluation, pending and grouping intervals chosen so a simulated two-minute event
produces a result quickly. Before this is relied on for real production monitoring those
should be relaxed back toward values that tolerate normal traffic noise.
