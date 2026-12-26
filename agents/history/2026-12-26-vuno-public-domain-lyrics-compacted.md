# Public-domain lyrics lookup in Vuno

Vuno preview.11 uses the existing Draft lyrics and Draft brief & lyrics
actions for explicit title lookup prompts. The built-in catalog fetches
pinned Wikisource revisions from three identified 1806–1895 editions.
The extracted lyric text must match a pinned digest because referenced
scan-page transclusions can change independently. A catalog miss ends the
request without trying other websites or asking the model to supply words.

The lyrics field and blank title are populated using the identified edition.
The lookup command is cleared from the brief so it is not sent to the music
engine. If DeepSeek is configured, Vuno sends only the verified words to
the existing formatting flow. It falls back to the source text if formatting
fails. The feature adds no buttons, settings or configurable network targets.

Go tests passed for routing, catalog misses, provenance and formatting
fallbacks. A live smoke test verified all 12 pinned texts, and a standalone
390px browser test exercised real Wikisource lookup, a catalog miss, lyrics
retention and the ordinary draft action. DeepSeek formatting was mocked.

The standalone installation uses the same preview.11 executable as the
public release. It retained both saved tracks and the running engine. The
authenticated Cloudflare URL served the new app and the expected catalog
miss for an unsupported title. The managed install verified a fresh login
and live lookup, upgrade from preview.154, retained identity and library,
the Workspace app picker, and rollback.

Workspace `v0.3.0-preview.155` published 998 verified assets from `7a8527b`.
Channel commit `b14e4b7` propagated to the anonymous raw endpoint. The
standard Workspace updater offered Vuno preview.11 to the preview.154
fixture. Anonymous downloads matched the staged SHA-256 values for
`Vuno.exe` and `workspace-package-mymusic.bin`
(`0c36047a9a2b6a2ce8c62bf0d6c18d63dad375e887a17a8a5c931b9347fcc4e7`)
and the signed Android preview.26 APK
(`e2344a5bed0250058f9bfc0cb341d5c7c3e2c0ce70325535298013df6a7d70da`).
