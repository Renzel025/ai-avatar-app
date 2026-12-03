# Alert-Triggered Testing Automation

A monitoring alert that doesn't just page someone, it runs the test itself. When a
provider's traffic drops or spikes outside its expected range, Grafana fires a webhook
that ends in a real browser logging in, opening that provider's game, placing a minimum
bet, and posting the result to the operations chat. The alert answers its own question:
is the provider actually broken, or is the metric lying?

The chain crosses two machines. Prometheus and Grafana run in Docker on a server; the
browser automation runs on a Mac. They are joined by a private mesh network rather than
an exposed endpoint, so nothing had to be opened on the server's security group and no
domain was needed.

Between them sits a small local HTTP server that launches the run in the background and
holds a PID lock, so a second alert landing mid-run is skipped rather than starting a
competing browser session against the same account.
