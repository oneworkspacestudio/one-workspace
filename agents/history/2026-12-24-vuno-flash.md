# Vuno switches to ACE Music V1 Flash 2B

The ACE-Step 1.5 runtime answered health checks with its 5Hz language model
disabled, then failed prompt-only vocal jobs. Vuno now uses the official ACE
Music V1 Flash 0.4.0 Windows runtime and Flash 2B checkpoint revision
`24af681c6be59f85cca8213a898de2e0b854ea04`. Flash accepts supplied lyrics for
vocals and descriptions for instrumentals.

A local adapter provides Vuno's existing ACE-Step job protocol. The owner's
first-use shortcut now starts Flash and the adapter, with the original shortcut
backed up. The runtime, Python environment, model weights, caches, logs and
output live under `I:\Programs\ACE-Music-Flash-for-Vuno`. The Tesla P40 uses
PyTorch CUDA 12.6 and Transformers with staged model loading.

The isolated test loaded all three model components and completed plan-only
inference. Production cold startup through the owner shortcut loaded all three
components and the bridge reported ready on Vuno's default loopback port.
The installed Vuno executable reported its default Flash connection ready
in an isolated check. The Vuno Go tests and the bridge protocol tests passed.

The bridge subsequently returned HTTP 400 for description-only submissions.
The adapter now translates Vuno's description-only request to a Flash
instrumental. Explicit instrumentals and supplied vocal lyrics use the same
mapping as before.

A later cold start spent almost six minutes loading the language model.
Vuno's five-minute window expired, and the bridge's separate ten-minute
deadline ended the worker while it was still loading audio models. The
bridge now serves loading and recovery status immediately. Vuno preview.6
shows these updates and gives a reporting engine up to twenty minutes to
become ready.

The launcher now restarts the local Flash process with backoff and keeps
the bridge running during recovery. The default Windows profile keeps
model workers resident between requests. A resident startup failure retries
with staged loading, which brings the audio workers up on demand. The
startup check remains metadata-only. On the owner's Tesla P40, Flash loaded
all three model components and reached ready in about four minutes and 43
seconds. An isolated launcher fixture verified the recovery status, engine
replacement, bridge continuity and explicit maintenance stop.
