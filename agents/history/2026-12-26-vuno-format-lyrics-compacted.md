# Formatting supplied lyrics in Vuno

Vuno preview.10 imports local UTF-8 and UTF-16 text files into the Lyrics
field. Format lyrics sends the supplied text to DeepSeek with the owner's
configured key and checks the resulting word sequence before applying the
layout, punctuation and section labels. The draft actions from preview.9
remain available. Browser formatting only replaces the same text that was
submitted, so an edit made during the request stays in the form.

The server rejects formatting calls with title or brief data alone, rewritten
words, reordered or missing lines, and sections containing extra lyric text.
Tests included a mocked DeepSeek response and a formatting-only draft with
section labels. The existing Flash runtime and library contracts carry forward.
