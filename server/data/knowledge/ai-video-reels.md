# AI Video Reel Generator (part time project)

A pipeline that generates short-form vertical videos and routes them through a human
approval step before publishing. One command produces a finished 9:16 MP4 with narration
and word-level karaoke captions, posts it to a Lark group as an interactive card, and
publishes to Instagram only if a person presses the button.

Claude is used for the three judgement steps — writing the script, selecting footage, and
reviewing the finished video. Everything else is a local binary or a free API.

## The pipeline

A linear sequence of independent stages. Each module does one job and holds no state
between runs; everything flows through a shared script model and lands in a per-video
manifest file, which is the handoff to the approval and publishing halves.

```
script_gen   Claude     -> title, summary, hook, five or six scenes, caption
footage      stock API  -> around six candidate clips per scene
selector     Claude     -> picks the clip and the 9:16 crop (the "AI edit")
voice        local TTS  -> narration audio per scene, offline
timing       local ASR  -> word timings, reconciled against the known script
captions                -> karaoke subtitle file
edit         ffmpeg     -> per-scene segments, concat, grade, burn captions and hook
check        ffprobe    -> audio sanity, then Claude vision on sampled frames
review       Lark       -> cover upload, public URL, card with three buttons
webhook      FastAPI    -> button callback: publish, discard, or regenerate
publish      Graph API  -> Reels container, poll, publish (dry-run by default)
```

Rendering happens in two passes — normalise each scene, then concatenate and burn —
rather than one large filter graph, so a single misbehaving scene can be debugged in
isolation.

## Design decisions worth knowing

**Speech recognition is used for alignment, not transcription.** The script text is
already known, so the recogniser's word timings are mapped back onto the script's own
words by diffing the two. Without that step, a mishearing gets burned into the video
permanently. The recogniser also only accepts 16 kHz mono, so audio is resampled before
it is passed in.

**One tunnel serves two roles.** The webhook server also mounts the output directory, so
the approval card's preview and the publishing platform's video fetch use the same public
hostname as the callback. The platform fetches the file itself, so the tunnel has to stay
up for the whole publish.

**Publishing is dry-run by default.** A flag short-circuits the three-step upload flow to
log the payload instead, so the pipeline can be exercised end to end without posting
anything.

## Gotchas that cost real debugging time

**Environment variables are read once at import.** The config module loads them at module
load, so editing the environment file does nothing to an already-running server — it has
to be restarted. This caused two separate multi-hour debugging sessions: encrypted
callbacks failing, and stale publishing credentials.

**The system's default media tool is the wrong build.** The one on the default path has
no subtitle or font rendering support, so text silently does not render at all. Every
call goes through an explicit configured path to a full build instead.

**Claude request shape varies by model tier.** A capability check gates adaptive thinking
and the effort setting, because the smaller model returns a 400 for both. Structured
output schemas also reject a minimum-items constraint above one, so the scene count is
enforced in code after the response rather than in the schema.

**A subscription credential shares its quota with the coding assistant.** Heavy use in the
same period rate-limits the pipeline's larger-model calls with a 429 while the smaller
model still works. A console API key avoids this and takes precedence over the
subscription token.

**Interactive card callbacks are not events.** On this platform, a button press arrives
through a separate callback configuration with its own request URL rather than the event
subscription system, and console changes need a version release before they take effect.
This bot subscribes to no events at all.

**The publishing platform has two account identities.** Two different API hosts return
different IDs for the same account depending on which login type was used, and the IDs are
not interchangeable. A setting selects the host.

**Stock footage requires attribution.** The provider's terms require a prominent link and
photographer credit. The footage module does not currently capture the photographer from
the API response, so this is a known unimplemented requirement rather than an oversight.

## Working practices encoded in the repository

The repository carries skill and agent definitions that describe how its owner wants an
AI assistant to work: verify claims against the files before stating them, label each
claim as verified, inferred or unknown, ask rather than assume, and propose changes rather
than applying them unprompted.

There is no test suite. Verification is done by running the pipeline and inspecting the
output directory. To check a single stage, its module is imported and called directly —
each stage is independent and takes plain arguments.
