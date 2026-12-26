# Vuno generation progress and live playback

Vuno preview.8 adds a Library percentage driven by Flash's music-token count
and planned duration. The Flash bridge exposes bounded, committed stereo PCM
chunks. Vuno serves them over the same owner-only routes as the job so the
browser can play each completed part while rendering continues. The player
waits for the next part when it catches up. The saved track retains its usual
Play and Download actions, and ACE-Step engines without live updates continue
to use the existing job status and final download.

Go and bridge tests exercised progress, incremental event cursors, bounded
preview reads, engine failures and the saved track transition. Desktop and
390px browser acceptance verified progress, Web Audio playback before save,
stop, and ordinary playback after save with isolated synthetic data. The
standalone installation update preserved the existing Library track. The
running Flash bridge returned progress events and a correctly sized PCM slice
from the completed engine session. No new song was rendered for testing.

Workspace preview.153 seeds from the verified preview.152 bundle with the
existing integration 27 and Vuno package ownership. The Flash runtime and
model remain separately installed. The updated bridge scripts are maintained
with `cmd/mymusic` and the guide describes the required installation.

Vuno preview.9 enables protected Engine settings in the standalone app. A
single DeepSeek request can fill the brief and lyrics fields from an idea.
The two existing draft actions still work separately. Keys use the same
protected settings mechanism as managed Vuno and are never returned to the
browser. Standalone writes require the app's own origin. Tests covered
protected storage, restart, removal, and a combined draft with a mocked
DeepSeek response.

Workspace `v0.3.0-preview.153` published from `e191f46` with 998 verified
assets. Public update channel commit `6a38dc8` offered Vuno preview.9 in the
standard Workspace updater. Verification included managed fresh install,
upgrade and rollback, anonymous Vuno and package downloads, and the signed
Android companion preview.24. Standalone preview.9 was verified through its
Cloudflare route before being superseded by preview.10.
