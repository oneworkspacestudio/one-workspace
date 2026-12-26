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
