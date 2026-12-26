# Vuno development quick start

The repository README links to `docs/VUNO-DEVELOPMENT.md` for first launch,
engine setup, and the app structure. The guide points to the existing full
Workspace build instructions for suite work.

`scripts/vuno.ps1` exposes `run`, `test`, and `build`. Run uses
`dist/vuno-dev/data` unless `MYMUSIC_DATA` is set. Build produces
`dist/vuno/Vuno.exe`. A Go executable can be supplied with `-Go`.

Verified the startup command from outside the repository on Windows with
automatic browser launch disabled, a test engine URL, and the development
library. The Go tests, standalone executable build and version check, and
guide links passed. The guide and helper are source repository files.
