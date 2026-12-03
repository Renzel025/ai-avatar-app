# AI Video Reel Generator (part time project)

A pipeline that generates short-form vertical videos and routes them through a human
approval step before anything is published. One command produces a finished 9:16 MP4
with narration and word-level karaoke captions, posts it to a Lark group as an
interactive card, and publishes to Instagram only if a person presses the button.

Claude handles the three judgement calls: writing the script, picking which stock clip
fits each scene and how to crop it, and reviewing sampled frames of the finished video
before it is offered for approval. Everything else runs locally or on free APIs.
Narration is synthesised offline, and word timings come from a local speech model.

The interesting part is that timing is alignment, not transcription. The script is
already known, so the recogniser's output is mapped back onto the script's own words.
Without that step a mishearing would be burned into the video permanently.
