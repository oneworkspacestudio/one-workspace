# Vuno creation workflow

Preview.13 accepts separate submissions while a song is rendering. Vuno runs
one engine job at a time in submission order, shows each queue position in
the Library, and retains completed status independently of the waiting jobs.

The singer setting becomes a lead-vocal cue in the engine caption. Vuno
keeps the original brief and lyrics, with the vocal and timing choices,
in successful track records. The Library exposes an owner-only action to
load those settings into Create. Older records without saved inputs still
load and play normally.

Formatting sends long lyrics in sections, checks the model's word sequence,
and applies verse numbering and line-ending commas. The lyric field accepts
the formatted result without the previous character-count check.

Go and isolated mobile browser tests covered queue order, continuation after
failure, both vocal cues, saved-input reuse, and formatting beyond 12,000
characters. The browser exercised the app with an engine fixture and the
DeepSeek response was mocked.
