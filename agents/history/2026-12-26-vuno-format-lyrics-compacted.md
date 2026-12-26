# Formatting supplied lyrics in Vuno

Vuno preview.10 imports local UTF-8 and UTF-16 text files into the Lyrics
field. Format lyrics sends the supplied text to DeepSeek with the owner's
configured key and checks the resulting word sequence before applying the
layout, punctuation and section labels. The draft actions from preview.9
remain available. Browser formatting only replaces the same text that was
submitted, so an edit made during the request stays in the form.

The server rejects formatting calls with title or brief data alone, rewritten
words, reordered or missing lines, and sections containing extra lyric text.
Go tests used mocked DeepSeek responses, including contractions. At 390px the
browser imported a UTF-16 file, submitted only the supplied text, and applied
the section labels while preserving the music brief. Managed setup, upgrade
from preview.153, rollback, owner authentication, and app picker checks passed
with isolated fixtures. The standalone update preserved both saved tracks and
Engine settings. Its local engine and Cloudflare route were verified.

Workspace `v0.3.0-preview.154` published 998 verified assets from `7c7b739`.
Update channel commit `2bde802` reached the public raw URL, and the standard
Workspace updater offered Vuno preview.10 to a preview.153 installation.
Anonymous downloads for `Vuno.exe` and `workspace-package-mymusic.bin` matched
SHA-256 `cf3c5d8834f0c2d62683dd8474acb3d8cf8e88312ba87f95304d44d74a7b691a`.
The signed Android companion `OneWorkspace-Android-0.1.0-preview.25.apk`
matched SHA-256
`f53b3a0e20a3d4d8dc6abc3a1daecee4d2c79f62b1bcc3d936bda52204890046`.
